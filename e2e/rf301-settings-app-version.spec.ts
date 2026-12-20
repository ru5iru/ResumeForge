import { expect, test } from '@playwright/test';

test.describe('RF-301: App version and short commit in Settings', () => {
  test('shows app SemVer and short commit SHA in Settings without adding version text to the dashboard', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page.locator('[data-slot="app-version"]')).toHaveCount(0);

    await page.goto('/#/settings');
    const versionEl = page.locator('[data-slot="app-version"]');
    await expect(versionEl).toBeVisible();
    await expect(versionEl).toContainText(/ResumeForge v\d+\.\d+\.\d+ \([0-9a-f]{7,}|dev\)/i);
  });
});
