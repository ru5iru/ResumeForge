import { expect, test } from '@playwright/test';

test.describe('RF-287: Locale default paper size and PDF print guidance', () => {
  test('defaults new resumes to Letter for US locale, A4 for GB locale, and shows print guidance in Editor', async ({
    browser,
  }) => {
    // 1. en-US -> Letter
    const usContext = await browser.newContext({ locale: 'en-US' });
    const usPage = await usContext.newPage();
    await usPage.goto('/#/create');
    await expect(usPage.getByRole('radio', { name: 'Letter' })).toBeChecked();
    await expect(usPage.getByRole('radio', { name: 'A4' })).not.toBeChecked();
    await usContext.close();

    // 2. en-GB -> A4 + print guidance visible in Editor
    const gbContext = await browser.newContext({ locale: 'en-GB' });
    const gbPage = await gbContext.newPage();
    await gbPage.goto('/#/create');
    await expect(gbPage.getByRole('radio', { name: 'A4' })).toBeChecked();
    await expect(gbPage.getByRole('radio', { name: 'Letter' })).not.toBeChecked();

    await gbPage.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(gbPage).toHaveURL(/#\/editor\/.+$/);
    const guidance = gbPage.locator('[data-slot="pdf-print-guidance"]').first();
    await expect(guidance).toBeVisible();
    await expect(guidance).toContainText(/PDF viewer/i);
    await expect(guidance).toContainText(/paper size/i);
    await gbContext.close();
  });
});
