import { expect, type Page } from '@playwright/test';

// Shared by the photo template specs (RF-316, RF-317): synthetic avatar, compile and pixel sampling.

export const AVATAR_BLUE = [44, 111, 187];

export async function makeAvatarPng(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async (blue) => {
    const c = document.createElement('canvas');
    c.width = 500;
    c.height = 500;
    const g = c.getContext('2d')!;
    g.fillStyle = `rgb(${blue.join(',')})`;
    g.fillRect(0, 0, 500, 500);
    g.fillStyle = '#f2d2b6';
    g.beginPath();
    g.arc(250, 200, 90, 0, Math.PI * 2);
    g.fill();
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  }, AVATAR_BLUE);
  return Buffer.from(base64, 'base64');
}

export async function compile(page: Page) {
  await page.getByRole('button', { name: 'Compile PDF' }).click();
  await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 90_000 });
  await page.locator('[data-slot="pdf-viewer"] canvas').first().waitFor();
  // pdf.js paints the canvas after the viewer reports the page, so wait for real ink.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-slot="pdf-viewer"] canvas',
        )!;
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3]! > 0 && data[i]! < 200) return true;
        }
        return false;
      }),
    )
    .toBe(true);
}

/** Bounding box of avatar-blue pixels on the first rendered page, plus corner/centre samples. */
export async function samplePhoto(page: Page) {
  return page.evaluate((blue) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-slot="pdf-viewer"] canvas')!;
    const g = canvas.getContext('2d')!;
    const { width, height } = canvas;
    const data = g.getImageData(0, 0, width, height).data;
    const isBlue = (x: number, y: number) => {
      const i = (y * width + x) * 4;
      return (
        Math.abs(data[i]! - blue[0]!) < 40 &&
        Math.abs(data[i + 1]! - blue[1]!) < 40 &&
        Math.abs(data[i + 2]! - blue[2]!) < 40
      );
    };
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (isBlue(x, y)) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }
    if (maxX < 0) return null;
    const inset = Math.round((maxX - minX) * 0.04);
    return {
      width: maxX - minX,
      height: maxY - minY,
      pageWidth: width,
      topLeftBlue: isBlue(minX + inset, minY + inset),
      centreBlue: isBlue(Math.round((minX + maxX) / 2), minY + inset * 2),
      leftOfPhotoCentreY: minX,
    };
  }, AVATAR_BLUE);
}
