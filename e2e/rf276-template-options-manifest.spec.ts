import { expect, test } from '@playwright/test';

test.describe('RF-276: Template options manifest in Design panel and reset notices', () => {
  test('clamps incompatible options with a clear notice on switch and shows only supported options in Design tab', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // Go to Design tab on Classic and customize options that Compact does not support
    await page.getByRole('tab', { name: 'Design' }).click();
    await page.getByLabel('Page size').selectOption('Letter');
    await page.getByLabel('Accent colour').selectOption('navy');
    await page.getByLabel('Spacing').selectOption('relaxed');
    await page.getByLabel('Font size (pt)').fill('12');
    await page.getByLabel('Margins (mm)').fill('25');
    await page.getByRole('button', { name: 'Save formatting' }).click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();

    // Switch to Compact via inline template switcher
    await page.locator('[data-template-option="compact"]').click();

    // Verify notice names every reset option while keeping compatible Letter & Navy
    const notice = page
      .getByRole('status')
      .filter({ hasText: /Adjusted options not supported by Compact/i });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Font size');
    await expect(notice).toContainText('Margins');
    await expect(notice).toContainText('Spacing');

    await expect(page.getByLabel('Page size')).toHaveValue('Letter');
    await expect(page.getByLabel('Accent colour')).toHaveValue('navy');
    await expect(page.getByLabel('Font size (pt)')).toHaveValue('11');
    await expect(page.getByLabel('Margins (mm)')).toHaveValue('20');
    await expect(page.getByLabel('Spacing')).toHaveValue('compact');

    // Compact Design panel explains its limits and omits 'relaxed' from Spacing
    await expect(page.locator('[data-slot="template-options-note"]')).toContainText(
      'Compact caps font size at 11 pt',
    );
    await expect(page.getByLabel('Spacing').locator('option')).toHaveText(['compact', 'normal']);

    // Negative path: typing 12 pt on Compact produces an inline validation error
    await page.getByLabel('Font size (pt)').fill('12');
    await page.getByRole('button', { name: 'Save formatting' }).click();
    await expect(page.getByText(/supports font sizes between 10 and 11 pt/i)).toBeVisible();
  });
});
