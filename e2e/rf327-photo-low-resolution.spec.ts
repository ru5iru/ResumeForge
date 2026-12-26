import { expect, test, type Page } from '@playwright/test';

async function makePng(page: Page, size: number): Promise<Buffer> {
  const base64 = await page.evaluate(async (n) => {
    const c = document.createElement('canvas');
    c.width = n;
    c.height = n;
    const g = c.getContext('2d')!;
    g.fillStyle = '#2980b9';
    g.fillRect(0, 0, n, n);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  }, size);
  return Buffer.from(base64, 'base64');
}

test.describe('RF-327 low-resolution photo hint', () => {
  test('warns for a tiny photo and for heavy zoom, never for a large photo, and does not block', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page.locator('[data-slot="photo-panel"]')).toBeVisible();
    const hint = page.locator('[data-slot="photo-low-resolution"]');
    const input = page.getByLabel('Choose headshot file');

    await input.setInputFiles({
      name: 'tiny.png',
      mimeType: 'image/png',
      buffer: await makePng(page, 40),
    });
    await expect(hint).toBeVisible();
    await expect(hint).toContainText('40 × 40 px');
    await expect(page.getByRole('button', { name: 'Use this photo' })).toBeEnabled();
    await page.locator('[data-slot="photo-crop"]').getByRole('button', { name: 'Cancel' }).click();
    await expect(hint).toHaveCount(0);

    const big = await makePng(page, 700);
    await input.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: big });
    await expect(page.getByRole('img', { name: 'Crop preview of your headshot' })).toBeVisible();
    await expect(hint).toHaveCount(0);
    await page.getByRole('slider', { name: 'Zoom' }).fill('4');
    await expect(hint).toBeVisible();
    await expect(hint).toContainText('175 × 175 px');
    await page.getByRole('slider', { name: 'Zoom' }).fill('1');
    await expect(hint).toHaveCount(0);
  });
});
