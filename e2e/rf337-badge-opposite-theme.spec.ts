import { expect, test } from '@playwright/test';

// RF-337: the attribution badge always uses the opposite colour theme to the app.
const badgeClass = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () => document.getElementById('rr-badge-host')?.shadowRoot?.querySelector('.badge')?.className,
  );

test('badge theme is the opposite of the app theme and follows changes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/#/settings');
  await expect.poll(() => badgeClass(page)).toContain('dark');

  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await expect.poll(() => badgeClass(page)).toContain('light');

  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'light';
  });
  await expect.poll(() => badgeClass(page)).toContain('dark');

  await page.evaluate(() => {
    delete document.documentElement.dataset.theme;
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => badgeClass(page)).toContain('light');
});
