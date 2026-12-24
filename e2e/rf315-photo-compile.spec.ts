import { expect, test } from '@playwright/test';

// RF-315: the headshot reaches the real BusyTeX worker as photo.jpg and ends up in the PDF.

const SOURCE_WITH_PHOTO = [
  '\\documentclass{article}',
  '\\usepackage{graphicx}',
  '\\begin{document}',
  'Photo compile check',
  '\\includegraphics[width=3cm]{photo.jpg}',
  '\\end{document}',
].join('\n');

test.describe('RF-315: compiling with a photo asset', () => {
  test('embeds the photo, leaves photo-less compiles alone, and rejects a missing photo', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');
    const result = await page.evaluate(async (withPhoto) => {
      const compiler = await import('/src/components/preview/busytexBrowserCompiler.ts');
      const core = await import('/src/modules/core/index.ts');
      const photoModule = await import('/src/modules/photo/index.ts');

      const canvas = document.createElement('canvas');
      canvas.width = 500;
      canvas.height = 500;
      const g = canvas.getContext('2d')!;
      for (let i = 0; i < 500; i += 10) {
        g.fillStyle = `hsl(${(i * 7) % 360} 70% 50%)`;
        g.fillRect(i, 0, 10, 500);
      }
      const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), 'image/png'));
      const photo = await photoModule.processPhotoFile(blob, {});

      const base = core.createEmptyResumeDocument('Photo compile');
      const target = {
        resumeId: base.id,
        revision: base.revision,
        sourceHash: 'a'.repeat(64),
        templateId: base.layout.templateId,
        templateVersion: '1.0.0',
      };
      const plainSource = withPhoto.replace('\\includegraphics[width=3cm]{photo.jpg}', '');
      const run = (document_: unknown, source: string) =>
        compiler.compileResumeWithBusyTex({
          document: document_,
          target,
          source,
          mode: 'custom',
        });
      const describe = (
        outcome: { ok: true; artifact: { pdf: Uint8Array } } | { ok: false; errorMessage: string },
      ) =>
        outcome.ok
          ? {
              ok: true,
              bytes: outcome.artifact.pdf.byteLength,
              image: /\/Subtype\s*\/Image/.test(
                new TextDecoder('latin1').decode(outcome.artifact.pdf),
              ),
            }
          : { ok: false, message: outcome.errorMessage };

      const withPhotoDoc = { ...base, photo };
      return {
        photoBytes: core.photoToBytes(photo).byteLength,
        withPhoto: describe(await run(withPhotoDoc, withPhoto)),
        withoutPhotoUse: describe(await run(withPhotoDoc, plainSource)),
        noPhotoDoc: describe(await run(base, plainSource)),
        missingPhoto: describe(await run(base, withPhoto)),
      };
    }, SOURCE_WITH_PHOTO);

    expect(result.withPhoto.ok).toBe(true);
    expect(result.withPhoto.image).toBe(true);
    expect(result.withPhoto.bytes! - result.noPhotoDoc.bytes!).toBeGreaterThan(
      result.photoBytes * 0.5,
    );
    expect(result.withoutPhotoUse.ok).toBe(true);
    expect(result.withoutPhotoUse.image).toBe(false);
    expect(result.withoutPhotoUse.bytes).toBe(result.noPhotoDoc.bytes);
    expect(result.noPhotoDoc.ok).toBe(true);
    // A source that asks for photo.jpg when the document has none fails inside LaTeX, not silently.
    expect(result.missingPhoto.ok).toBe(false);
  });
});
