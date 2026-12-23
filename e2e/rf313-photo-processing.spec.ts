import { expect, test, type Page } from '@playwright/test';

// RF-313: the browser image pipeline (ADR-0011). Runs in a real browser because it needs
// createImageBitmap and canvas. The module is imported through the dev server.

async function inPage<T>(page: Page, script: string): Promise<T> {
  return page.evaluate(async (source) => {
    const run = new Function(`return (async () => { ${source} })();`);
    return run();
  }, script) as Promise<T>;
}

const PRELUDE = `
  const photo = await import('/src/modules/photo/index.ts');
  const core = await import('/src/modules/core/index.ts');
  const makeCanvasBlob = async (w, h, draw, type) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    return new Promise((r) => c.toBlob((b) => r(b), type, 0.92));
  };
  const pixelOf = async (jpegBase64, x, y) => {
    const bytes = core.photoToBytes({ jpegBase64 });
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    return Array.from(g.getImageData(x, y, 1, 1).data);
  };
`;

test.describe('RF-313: photo processing in the browser', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/');
  });

  test('crops to a centred 400 px square JPEG and honours zoom and offset', async ({ page }) => {
    const result = await inPage<{
      width: number;
      height: number;
      bytes: number;
      startsWithSoi: boolean;
      center: number[];
      left: number[];
      right: number[];
      movedLeft: number[];
      schemaOk: boolean;
    }>(
      page,
      `${PRELUDE}
      // 1600 x 900 landscape: left half red, right half blue.
      const blob = await makeCanvasBlob(1600, 900, (g, w, h) => {
        g.fillStyle = '#ff0000'; g.fillRect(0, 0, w / 2, h);
        g.fillStyle = '#0000ff'; g.fillRect(w / 2, 0, w / 2, h);
      }, 'image/png');
      const centred = await photo.processPhotoFile(blob, { altText: ' Me ' });
      const moved = await photo.processPhotoFile(blob, { offsetX: -1 });
      const bytes = core.photoToBytes(centred);
      return {
        width: centred.widthPx,
        height: centred.heightPx,
        bytes: bytes.length,
        startsWithSoi: bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
        center: await pixelOf(centred.jpegBase64, 200, 200),
        left: await pixelOf(centred.jpegBase64, 30, 200),
        right: await pixelOf(centred.jpegBase64, 370, 200),
        movedLeft: await pixelOf(moved.jpegBase64, 330, 200),
        schemaOk: core.resumePhotoSchema.safeParse(centred).success && centred.altText === 'Me',
      };`,
    );
    expect(result.width).toBe(400);
    expect(result.height).toBe(400);
    expect(result.bytes).toBeLessThanOrEqual(150_000);
    expect(result.startsWithSoi).toBe(true);
    expect(result.schemaOk).toBe(true);
    // Centred 900 px square covers x 350..1250: red up to the seam, blue after it.
    expect(result.left[0]).toBeGreaterThan(200);
    expect(result.left[2]).toBeLessThan(80);
    expect(result.right[2]).toBeGreaterThan(200);
    expect(result.right[0]).toBeLessThan(80);
    // Offset -1 moves the square to x 0..900, so x = 330 of 400 (source x 742) is still red.
    expect(result.movedLeft[0]).toBeGreaterThan(200);
  });

  test('strips EXIF and other metadata blocks', async ({ page }) => {
    const result = await inPage<{
      hadExifBefore: boolean;
      hasExifAfter: boolean;
      hasGpsAfter: boolean;
      markers: string[];
    }>(
      page,
      `${PRELUDE}
      const base = await makeCanvasBlob(800, 600, (g, w, h) => { g.fillStyle = '#336699'; g.fillRect(0, 0, w, h); }, 'image/jpeg');
      const src = new Uint8Array(await base.arrayBuffer());
      // Insert an APP1 "Exif" segment with a fake GPS tag name right after SOI.
      const payload = new TextEncoder().encode('Exif\\0\\0GPSLatitude=6.9271N;Make=SecretCam');
      const len = payload.length + 2;
      const app1 = new Uint8Array([0xff, 0xe1, len >> 8, len & 255, ...payload]);
      const withExif = new Uint8Array(src.length + app1.length);
      withExif.set(src.subarray(0, 2), 0); withExif.set(app1, 2); withExif.set(src.subarray(2), 2 + app1.length);
      const asText = (u8) => new TextDecoder('latin1').decode(u8);
      const out = await photo.processPhotoFile(new Blob([withExif], { type: 'image/jpeg' }));
      const outBytes = core.photoToBytes(out);
      // Collect marker ids before the scan data starts.
      const markers = [];
      for (let i = 2; i < outBytes.length - 4;) {
        if (outBytes[i] !== 0xff) break;
        const m = outBytes[i + 1]; markers.push(m.toString(16));
        if (m === 0xda) break;
        i += 2 + ((outBytes[i + 2] << 8) | outBytes[i + 3]);
      }
      return {
        hadExifBefore: asText(withExif).includes('GPSLatitude'),
        hasExifAfter: asText(outBytes).includes('Exif'),
        hasGpsAfter: asText(outBytes).includes('GPS') || asText(outBytes).includes('SecretCam'),
        markers,
      };`,
    );
    expect(result.hadExifBefore).toBe(true);
    expect(result.hasExifAfter).toBe(false);
    expect(result.hasGpsAfter).toBe(false);
    expect(result.markers).not.toContain('e1');
  });

  test('flattens transparency to white and rejects bad input with clear codes', async ({
    page,
  }) => {
    const result = await inPage<{
      corner: number[];
      wrongType: string;
      tooBig: string;
      garbage: string;
    }>(
      page,
      `${PRELUDE}
      const transparent = await makeCanvasBlob(600, 600, (g) => { g.clearRect(0, 0, 600, 600); g.fillStyle = '#000'; g.fillRect(250, 250, 100, 100); }, 'image/png');
      const out = await photo.processPhotoFile(transparent);
      const codeOf = async (blob) => { try { await photo.processPhotoFile(blob); return 'no error'; } catch (e) { return e.code; } };
      return {
        corner: await pixelOf(out.jpegBase64, 4, 4),
        wrongType: await codeOf(new Blob(['hello'], { type: 'text/plain' })),
        tooBig: await codeOf(new Blob([new Uint8Array(core.PHOTO_MAX_INPUT_BYTES + 1)], { type: 'image/jpeg' })),
        garbage: await codeOf(new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/png' })),
      };`,
    );
    expect(Math.min(...result.corner.slice(0, 3))).toBeGreaterThan(235);
    expect(result.wrongType).toBe('unsupported_type');
    expect(result.tooBig).toBe('input_too_large');
    expect(result.garbage).toBe('decode_failed');
  });

  test('keeps a noisy large photo under the byte limit by lowering quality', async ({ page }) => {
    const result = await inPage<{ bytes: number; ok: boolean }>(
      page,
      `${PRELUDE}
      const blob = await makeCanvasBlob(1200, 1200, (g, w, h) => {
        const img = g.createImageData(w, h);
        let s = 12345;
        for (let i = 0; i < img.data.length; i += 4) { s = (s * 1664525 + 1013904223) >>> 0; img.data[i] = s >>> 24; img.data[i+1] = (s >>> 16) & 255; img.data[i+2] = (s >>> 8) & 255; img.data[i+3] = 255; }
        g.putImageData(img, 0, 0);
      }, 'image/png');
      try {
        const out = await photo.processPhotoFile(blob);
        return { bytes: core.photoToBytes(out).length, ok: true };
      } catch (e) { return { bytes: -1, ok: e.code === 'output_too_large' }; }`,
    );
    // Pure noise is the worst case: it must either fit the limit or fail with a clear code.
    expect(result.ok).toBe(true);
    if (result.bytes >= 0) expect(result.bytes).toBeLessThanOrEqual(150_000);
  });
});
