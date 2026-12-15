import { expect, test } from '@playwright/test';

test.describe('RF-229: Page titles and resume-named editor heading', () => {
  test('sets distinct document.title on every route and 404 screen, and updates both title and h1 when opening or renaming a resume', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page).toHaveTitle('Dashboard - ResumeForge');

    await page.goto('/#/create');
    await expect(page).toHaveTitle('Create resume - ResumeForge');

    await page.goto('/#/import');
    await expect(page).toHaveTitle('Import resume - ResumeForge');

    await page.goto('/#/templates');
    await expect(page).toHaveTitle('Templates - ResumeForge');

    await page.goto('/#/settings');
    await expect(page).toHaveTitle('Settings - ResumeForge');

    await page.goto('/#/editor');
    await expect(page).toHaveTitle('Editor - ResumeForge');
    await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();

    await page.goto('/#/does-not-exist-route');
    await expect(page).toHaveTitle('Page not found - ResumeForge');

    // Create a resume and verify editor h1 and document.title both name it
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Alpha CV');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await expect(page).toHaveTitle('Alpha CV - Editor - ResumeForge');
    await expect(page.getByRole('heading', { level: 1, name: 'Alpha CV' })).toBeVisible();

    // Rename the resume in the editor and verify both h1 and document.title update live
    await page.getByRole('button', { name: 'Rename Alpha CV' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('Beta Staff CV');
    await dialog.getByRole('button', { name: /Save|Rename/i }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Beta Staff CV' })).toBeVisible();
    await expect(page).toHaveTitle('Beta Staff CV - Editor - ResumeForge');
  });
});
