import { expect, test } from '@playwright/test';

test.describe('RF-222: Explain and recover from blocked storage', () => {
  test('explains blocked storage on every route without technical wording, disables create, hides Offline ready, and offers starter download', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', {
        value: undefined,
        configurable: true,
      });
    });

    for (const route of ['/#/', '/#/create', '/#/import', '/#/templates', '/#/settings']) {
      await page.goto(route);
      const notice = page.locator('[data-slot="blocked-storage-notice"]');
      await expect(notice).toBeVisible();
      await expect(notice).toContainText('Saving is turned off in this browser');
      await expect(notice).toContainText('Chrome or Edge');
      await expect(notice).toContainText('Firefox');
      await expect(notice).toContainText('Safari');

      // No technical IndexedDB/Dexie/migrate wording and no Offline ready claim
      const bodyText = await page.locator('main').innerText();
      expect(bodyText).not.toMatch(/IndexedDB|Dexie|migrate/i);
      expect(bodyText).not.toMatch(/Offline ready/i);
    }

    // Create action is disabled when storage is blocked
    await page.goto('/#/create');
    await expect(page.getByRole('button', { name: 'Create blank resume' })).toBeDisabled();

    // Download starter resume (.txt) works even with storage blocked
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page
        .locator('[data-slot="blocked-storage-notice"]')
        .getByRole('button', { name: 'Download starter resume (.txt)' })
        .click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.txt$/);
  });
});
