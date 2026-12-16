import { expect, test } from '@playwright/test';

test.describe('RF-239: Third-audit sign-off scenarios', () => {
  test('verifies titles, empty-entry refusal, unsaved navigation guard, Templates target picker, and unified duplicate naming in one end-to-end journey', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page).toHaveTitle('Dashboard - ResumeForge');

    // Create two resumes
    for (const title of ['Audit First CV', 'Audit Second CV']) {
      await page.goto('/#/create');
      await expect(page).toHaveTitle('Create resume - ResumeForge');
      await page.getByLabel('Resume title').fill(title);
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      await expect(page).toHaveTitle(`${title} - Editor - ResumeForge`);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    }

    // Empty Education entry refused with specific inline message
    const sectionNav = page.getByRole('navigation', { name: 'Resume sections' });
    await sectionNav.getByRole('button', { name: 'Education' }).click();
    await page.getByRole('button', { name: 'Add education' }).click();
    await page.getByRole('button', { name: 'Save education' }).click();
    await expect(page.getByText(/Enter a school or institution name/i)).toBeVisible();

    // Unsaved Summary edit prompts on Dashboard click and persists via Save and leave
    await sectionNav.getByRole('button', { name: 'Summary' }).click();
    await page.getByRole('textbox', { name: /Summary/i }).fill('Third-audit sign-off summary.');
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Dashboard', exact: true })
      .click();
    const unsavedDialog = page.getByRole('dialog', { name: /You have unsaved changes/i });
    await expect(unsavedDialog).toBeVisible();
    await unsavedDialog.getByRole('button', { name: 'Save and leave' }).click();
    await expect(page).toHaveURL(/#\/$/);

    // Duplicate Audit First CV -> Copy of Audit First CV
    await page.getByRole('button', { name: 'Duplicate Audit First CV', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Copy of Audit First CV', exact: true }),
    ).toBeVisible();

    // Templates page lets user pick Audit First CV explicitly
    await page.goto('/#/templates');
    await expect(page).toHaveTitle('Templates - ResumeForge');
    const picker = page.getByLabel('Apply template to');
    const firstVal = await picker
      .locator('option', { hasText: /^Audit First CV \(/ })
      .getAttribute('value');
    expect(firstVal).toBeTruthy();
    await picker.selectOption(firstVal!);
    await page
      .getByRole('button', { name: /Modern/i })
      .first()
      .click();
    await expect(
      page.getByRole('status').filter({ hasText: /Applied modern template to "Audit First CV"/i }),
    ).toBeVisible();
  });

  test('verifies custom LaTeX mode form banner and plain-language restore error wording', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Audit Custom Mode CV');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    const banner = page.locator('[data-slot="custom-mode-form-banner"]');
    await expect(banner).toBeVisible();
    await expect(page.locator('[data-slot="preview-custom-mode-badge"]')).toBeVisible();
    await banner.getByRole('button', { name: 'Return to generated mode' }).click();
    await expect(banner).toHaveCount(0);

    await page.goto('/#/settings');
    await expect(page).toHaveTitle('Settings - ResumeForge');
    await page.getByLabel('Import backup JSON file').setInputFiles({
      name: 'corrupt.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{bad'),
    });
    const alert = page.locator('[data-slot="backup-restore-section"] [role="alert"]');
    await expect(alert).toContainText(/not readable JSON/i);
    await expect(alert).not.toContainText(/Unexpected token/i);
  });
});
