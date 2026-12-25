import { expect, test } from '@playwright/test';

test.describe('RF-237: Unified terminology and distinguishable duplicate names', () => {
  test('uses consistent Create resume, Open editor, and Export backup labels across routes and numbers repeated duplicates', async ({
    page,
  }) => {
    // 1. Dashboard and Templates both use "Create resume"
    await page.goto('/#/');
    await expect(
      page
        .getByRole('region', { name: 'Your resumes' })
        .getByRole('link', { name: 'Create resume' }),
    ).toBeVisible();

    await page.goto('/#/templates');
    await expect(
      page
        .locator('[data-slot="templates-target-bar"]')
        .getByRole('link', { name: 'Create resume' }),
    ).toBeVisible();

    // 2. Create Alpha CV, check Editor uses "Export backup"
    await page.goto('/#/create');
    await expect(page.getByRole('heading', { level: 1, name: 'Create resume' })).toBeVisible();
    await page.getByLabel('Resume title').fill('Alpha CV');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await page
      .locator('[data-slot="editor-export-menu"]')
      .getByRole('button', { name: 'Export', exact: true })
      .click();
    await expect(page.getByRole('button', { name: 'Export backup of Alpha CV' })).toBeVisible();

    // 3. On Dashboard, duplicating Alpha CV twice produces "Copy of Alpha CV" and "Copy 2 of Alpha CV"
    await page.goto('/#/');
    const alphaCard = page.locator('li', { hasText: 'Alpha CV' }).first();
    await expect(alphaCard.getByRole('link', { name: 'Open editor' })).toBeVisible();
    await expect(
      alphaCard.getByRole('button', { name: 'Export backup of Alpha CV' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Duplicate Alpha CV', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Copy of Alpha CV', exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Duplicate Alpha CV', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Copy 2 of Alpha CV', exact: true }),
    ).toBeVisible();

    // 4. Templates page also uses "Open editor"
    await page.goto('/#/templates');
    const picker = page.getByLabel('Apply template to');
    await picker.selectOption({ index: 1 });
    await expect(
      page.locator('[data-slot="templates-target-bar"]').getByRole('link', { name: 'Open editor' }),
    ).toBeVisible();
  });
});
