import { expect, test } from '@playwright/test';

test.describe('RF-235: Make custom LaTeX mode explicit in the structured forms', () => {
  test('shows sticky banner above forms and badge in preview header during custom mode, keeps fields editable, and exits cleanly via Return to generated mode', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('RF-235 Custom Mode Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    const banner = page.locator('[data-slot="custom-mode-form-banner"]');
    const previewBadge = page.locator('[data-slot="preview-custom-mode-badge"]');

    // 1. In generated mode, neither the custom-mode form banner nor preview badge appears
    await expect(banner).toHaveCount(0);
    await expect(previewBadge).toHaveCount(0);

    await page.getByLabel('Full name', { exact: true }).fill('Initial Name');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // 2. Switch to custom LaTeX mode -> sticky banner appears at top of form area AND badge appears in preview header
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    await expect(banner).toBeVisible();
    await expect(banner).toContainText(/will not change the compiled PDF/i);
    await expect(previewBadge).toBeVisible();
    await expect(previewBadge).toContainText('Custom LaTeX mode');

    // 3. Form fields are NOT disabled and editing still persists structured data locally
    const nameInput = page.getByLabel('Full name', { exact: true });
    await expect(nameInput).toBeEnabled();
    await nameInput.fill('Updated Structured Name');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // 4. Clicking Compare opens/scrolls the LaTeX source disclosure
    const latexDisclosure = page.locator('[data-slot="latex-disclosure"]');
    await latexDisclosure.locator('summary').click();
    await expect(latexDisclosure).not.toHaveAttribute('open', '');
    await banner.getByRole('button', { name: 'Compare' }).click();
    await expect(latexDisclosure).toHaveAttribute('open', '');

    // 5. Clicking Return to generated mode from the banner exits custom mode and keeps structured data intact
    await banner.getByRole('button', { name: 'Return to generated mode' }).click();
    await expect(banner).toHaveCount(0);
    await expect(previewBadge).toHaveCount(0);
    await expect(nameInput).toHaveValue('Updated Structured Name');
  });
});
