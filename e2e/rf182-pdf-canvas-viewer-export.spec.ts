import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

async function inspectCanvasPixels(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-slot="pdf-page-canvas"]');
    if (!canvas) {
      return { found: false, width: 0, height: 0, nonWhitePixels: 0 };
    }
    const ctx = canvas.getContext('2d');
    if (!ctx || canvas.width === 0 || canvas.height === 0) {
      return { found: true, width: canvas.width, height: canvas.height, nonWhitePixels: 0 };
    }
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let nonWhitePixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 255;
      const g = data[i + 1] ?? 255;
      const b = data[i + 2] ?? 255;
      const a = data[i + 3] ?? 0;
      if (a > 0 && (r < 245 || g < 245 || b < 245)) {
        nonWhitePixels += 1;
      }
    }
    return { found: true, width: canvas.width, height: canvas.height, nonWhitePixels };
  });
}

test.describe('RF-182: PDF Compile, Canvas Render, Viewer Controls, and .pdf Export', () => {
  test('paints real non-blank PDF ink pixels onto canvas, updates dimensions on zoom, blocks stale export, and downloads valid PDF', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-182 PDF Canvas Render Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Seed content so rendered PDF has rich visible text
    await page.getByLabel('Full name', { exact: true }).fill('Ada Lovelace');
    await page.getByLabel('Email', { exact: true }).fill('ada@example.com');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // Before compile: empty viewer, Cancel & Export PDF disabled
    await expect(page.locator('[data-slot="pdf-viewer-empty"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeDisabled();

    // Compile PDF -> wait for canvas data-rendered="true" and verify REAL painted ink pixels
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const canvas = page.locator('[data-slot="pdf-page-canvas"]');
    await expect(canvas).toBeVisible({ timeout: 90_000 });
    await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 90_000 });

    const initialPixels = await inspectCanvasPixels(page);
    expect(initialPixels.found).toBe(true);
    expect(initialPixels.width).toBeGreaterThanOrEqual(300);
    expect(initialPixels.height).toBeGreaterThanOrEqual(400);
    expect(initialPixels.nonWhitePixels).toBeGreaterThan(200);

    // Accessible text layer contains rendered resume text
    const textLayer = page.locator('[data-slot="pdf-text-layer"]');
    await expect(textLayer).toContainText('Ada Lovelace');
    await expect(textLayer).toContainText('ada@example.com');

    // Zoom in -> wait for async canvas re-render at larger scale and verify painted pixels
    const zoomLabel = page.getByLabel('Current zoom level');
    await expect(zoomLabel).toHaveText('100%');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(zoomLabel).not.toHaveText('100%');
    await expect(canvas).not.toHaveAttribute('data-rendered-scale', '1');
    const zoomedPixels = await inspectCanvasPixels(page);
    expect(zoomedPixels.width).toBeGreaterThan(initialPixels.width);
    expect(zoomedPixels.nonWhitePixels).toBeGreaterThan(200);

    // Zoom out back to 100%
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect(zoomLabel).toHaveText('100%');

    // Export PDF downloads real %PDF- bytes
    const exportPdfBtn = page.getByRole('button', { name: 'Export PDF' });
    await expect(exportPdfBtn).toBeEnabled();
    const pdfDownloadPromise = page.waitForEvent('download');
    await exportPdfBtn.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
    const pdfDownload = await pdfDownloadPromise;
    const pdfPath = await pdfDownload.path();
    expect(pdfPath).toBeTruthy();
    const pdfBytes = readFileSync(pdfPath!);
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBytes.byteLength).toBeGreaterThan(300);

    // Editing contact invalidates preview freshness & blocks Export PDF until recompiled
    await page.getByLabel('Location', { exact: true }).fill('London, UK');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.locator('[data-slot="outdated-preview-banner"]')).toBeVisible();
    await expect(exportPdfBtn).toBeDisabled();

    // Recompile restores freshness and paints updated content
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(exportPdfBtn).toBeEnabled({ timeout: 45_000 });
    await expect(textLayer).toContainText('London, UK');
  });
});
