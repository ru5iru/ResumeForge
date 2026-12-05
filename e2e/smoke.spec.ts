import { expect, test } from '@playwright/test';

test('opens ResumeForge starter workspace in Chromium with zero errors and zero external requests', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('request', (req) => {
    const url = req.url();
    if (/^https?:\/\//i.test(url) && !url.startsWith('http://127.0.0.1:4173')) {
      externalRequests.push(url);
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'ResumeForge' })).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 2, name: 'LaTeX proof-of-concept fixture' }),
  ).toBeVisible();
  await expect(page.locator('pre')).toContainText('Alex Example');

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
