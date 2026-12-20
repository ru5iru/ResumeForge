import { expect, test } from '@playwright/test';

test.describe('RF-296: Storage durability persistence request and Safari/iOS backup nudge', () => {
  test('calls navigator.storage.persist() when resumes exist and surfaces Safari/iOS 7-day risk plainly', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
    });
    const page = await context.newPage();

    try {
      await page.addInitScript(() => {
        let persistCalls = 0;
        (window as unknown as { __rfPersistCalls?: () => number }).__rfPersistCalls = () =>
          persistCalls;
        if (navigator.storage && typeof navigator.storage.persist === 'function') {
          const orig = navigator.storage.persist.bind(navigator.storage);
          navigator.storage.persist = async () => {
            persistCalls += 1;
            return orig();
          };
        }
      });

      await page.goto('/#/create');
      await page.getByLabel('Resume title').fill('Safari Durability Test');
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);

      await page.goto('/#/');
      const banner = page.locator('[data-slot="backup-reminder-banner"]');
      await expect(banner).toBeVisible();
      await expect(banner).toContainText(/7 days without use/i);
      await expect(banner).toContainText(/Home Screen or export a backup/i);

      const calls = await page.evaluate(
        () => (window as unknown as { __rfPersistCalls?: () => number }).__rfPersistCalls?.() ?? 0,
      );
      expect(calls).toBeGreaterThanOrEqual(1);
    } finally {
      await context.close();
    }
  });
});
