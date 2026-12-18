import { expect, test } from '@playwright/test';

test('the production build loads, creates a resume, saves it and reopens it after a reload', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  page.on('requestfailed', (request) => {
    problems.push(`request failed: ${request.url()}`);
  });

  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill('Smoke Resume');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);

  await page.getByLabel('Full name', { exact: true }).fill('Smoke Tester');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Smoke Tester');

  for (const route of ['templates', 'settings', 'import']) {
    await page.goto(`/#/${route}`);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  }

  expect(problems).toEqual([]);
});
