import { expect, test } from '@playwright/test';

test('catches simulated render error, offers reload and recovery, and never exposes personal data', async ({
  page,
}) => {
  await page.goto('/#/settings?simulateError=1');

  const alertRegion = page.getByRole('alert');
  await expect(alertRegion).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload application' })).toBeVisible();

  const bodyText = await page.locator('body').innerText();
  expect(bodyText).not.toContain('synthetic-pii@example.invalid');
  expect(bodyText).not.toContain('555-0199');
  expect(bodyText).not.toContain('Simulated render failure');

  // Recover back to Dashboard cleanly
  await page.getByRole('button', { name: 'Return to Dashboard' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'ResumeForge' })).toBeVisible();
});
