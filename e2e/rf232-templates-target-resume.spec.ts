import { expect, test } from '@playwright/test';

test.describe('RF-232: Templates page target resume picker', () => {
  test('offers Create resume when no resumes exist, and lets the user choose a non-default resume among three and apply a template', async ({
    page,
  }) => {
    // 1. With zero resumes, Templates offers Create resume
    await page.goto('/#/templates');
    const targetBar = page.locator('[data-slot="templates-target-bar"]');
    await expect(targetBar).toContainText(/No saved resumes yet/i);
    await expect(targetBar.getByRole('link', { name: 'Create resume' })).toBeVisible();

    // 2. Create three resumes: Alpha CV, Beta CV, Gamma CV
    for (const title of ['Alpha CV', 'Beta CV', 'Gamma CV']) {
      await page.goto('/#/create');
      await page.getByLabel('Resume title').fill(title);
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    }

    // 3. Visit Templates: picker lists all 3 resumes and none is pre-selected (RF-320)
    await page.goto('/#/templates');
    const picker = page.getByLabel('Apply template to');
    await expect(picker).toBeVisible();
    await expect(picker).toHaveValue('');
    await expect(targetBar.locator('[data-slot="templates-target-summary"]')).toHaveCount(0);

    // 4. Switch target to Alpha CV (non-default) and apply Academic template
    const alphaOptionValue = await picker
      .locator('option', { hasText: /^Alpha CV/ })
      .getAttribute('value');
    expect(alphaOptionValue).toBeTruthy();
    await picker.selectOption(alphaOptionValue!);
    await expect(targetBar.locator('[data-slot="templates-target-summary"]')).toContainText(
      'Alpha CV',
    );

    await page
      .getByRole('button', { name: /Use Academic|Select Academic|Academic/i })
      .first()
      .click();

    // Status message names Alpha CV and offers Open editor
    const status = page
      .getByRole('status')
      .filter({ hasText: /Applied academic template to "Alpha CV"/i });
    await expect(status).toBeVisible();

    // Clicking Open editor in the status banner opens Alpha CV with Academic selected
    await page.getByRole('link', { name: 'Open editor' }).last().click();
    await expect(page).toHaveURL(new RegExp(`#/editor/${alphaOptionValue}$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Alpha CV' })).toBeVisible();
  });
});
