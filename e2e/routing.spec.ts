import { expect, test } from '@playwright/test';

test('supports hash routing across all routes, survives reload, and handles unknown routes', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'ResumeForge' })).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Primary' });

  await nav.getByRole('link', { name: 'Create' }).click();
  await expect(page).toHaveURL(/#\/create$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Create resume' })).toBeVisible();

  await nav.getByRole('link', { name: 'Templates' }).click();
  await expect(page).toHaveURL(/#\/templates$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Templates' })).toBeVisible();

  await nav.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();

  // Direct hash navigation to parameterized editor route + full reload (static hosting check)
  await page.goto('/#/editor/demo-42');
  await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();
  await expect(
    page.getByText(/Opening your resume|No saved resume was found/).first(),
  ).toBeVisible();
  await expect(page.locator('body')).not.toContainText('demo-42');

  await page.reload();
  await expect(page).toHaveURL(/#\/editor\/demo-42$/);
  await expect(
    page.getByText(/Opening your resume|No saved resume was found/).first(),
  ).toBeVisible();

  // Unknown route handling + recovery back to Dashboard
  await page.goto('/#/does-not-exist');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Dashboard' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'ResumeForge' })).toBeVisible();
});
