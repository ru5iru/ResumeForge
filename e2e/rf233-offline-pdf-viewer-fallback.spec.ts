import { expect, test } from '@playwright/test';

test.describe('RF-233: Handle PDF viewer load failure offline', () => {
  test('shows a plain-language explanation and Retry when the PDF.js chunk fails to load, never raw dynamic-import text, and recovers on Retry', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Offline PDF Fallback Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByLabel('Full name').fill('Amara Silva');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await page.getByRole('textbox', { name: /Summary/i }).fill('Offline resilient resume.');
    await page.getByRole('button', { name: 'Save summary' }).click();

    // Block the lazy PDF.js chunk to simulate going offline before the viewer chunk was cached
    let blockPdfChunk = true;
    await page.route(/pdfjs-dist|\/assets\/pdf-[A-Za-z0-9_-]+\.js/i, async (route) => {
      if (blockPdfChunk) {
        await route.abort('failed');
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', { name: 'Compile PDF' }).click();

    // Plain-language error with Retry button appears; raw browser dynamic-import error never leaks
    const viewerError = page.locator('[data-slot="pdf-viewer-error"]');
    await expect(viewerError).toBeVisible({ timeout: 55_000 });
    await expect(viewerError).toContainText(/could not be loaded offline/i);
    await expect(viewerError).not.toContainText(/Failed to fetch dynamically imported module/i);

    // Export PDF remains enabled because the compiled PDF bytes are in memory
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled();

    // Re-enable the chunk and click Retry -> real PDF canvas renders cleanly
    blockPdfChunk = false;
    await viewerError.getByRole('button', { name: 'Retry' }).click();
    await expect(page.locator('[data-slot="pdf-page-canvas"]')).toHaveAttribute(
      'data-rendered',
      'true',
      { timeout: 30_000 },
    );
  });
});
