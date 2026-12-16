import { expect, test } from '@playwright/test';

test.describe('RF-238: Mobile PDF preview readability and full-screen view', () => {
  test('defaults to Fit width on a 390 px phone, renders a readable full-width canvas, and toggles Full screen with controls and Export PDF', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Mobile Preview Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByLabel('Full name', { exact: true }).fill('Kavinda Perera');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // Open mobile Preview tab via sticky Preview PDF shortcut
    await page.locator('[data-slot="mobile-preview-shortcut"]').click();

    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const inlineCanvas = page.locator('[data-slot="pdf-page-canvas"]').first();
    await expect(inlineCanvas).toHaveAttribute('data-rendered', 'true', { timeout: 55_000 });

    // Inline mobile canvas fills available width (well above the old 266 px issue)
    const inlineBox = await inlineCanvas.boundingBox();
    expect(inlineBox).not.toBeNull();
    expect(inlineBox!.width).toBeGreaterThanOrEqual(290);

    // Open Full screen preview overlay
    await page.getByRole('button', { name: 'Full screen' }).click();
    const overlay = page.locator('[data-slot="pdf-fullscreen-overlay"]');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByRole('button', { name: 'Export PDF' })).toBeVisible();
    await expect(overlay.getByRole('button', { name: 'Exit full screen' })).toBeVisible();

    const fsCanvas = overlay.locator('[data-slot="pdf-page-canvas"]');
    await expect(fsCanvas).toHaveAttribute('data-rendered', 'true', { timeout: 30_000 });
    const fsBox = await fsCanvas.boundingBox();
    expect(fsBox).not.toBeNull();
    expect(fsBox!.width).toBeGreaterThanOrEqual(340);

    // Exit full screen returns cleanly to the editor
    await overlay.getByRole('button', { name: 'Exit full screen' }).click();
    await expect(overlay).toHaveCount(0);
  });
});
