import { expect, test } from '@playwright/test';

test.describe('RF-187: Truthful offline and compiler status', () => {
  test('Dashboard and Settings never claim Offline ready or compiler assets cached without a service worker and caches', async ({
    page,
    context,
  }) => {
    for (const route of ['/#/', '/#/settings']) {
      await page.goto(route);
      const indicator = page.locator('[data-slot="offline-readiness-indicator"]');
      await expect(indicator).toBeVisible();
      await expect(indicator).toHaveAttribute('data-online', 'true');
      await expect(indicator).toHaveAttribute('data-offline-ready', 'false');
      await expect(indicator).toContainText('Not available offline yet');
      await expect(indicator).not.toContainText(/Offline ready/i);
      await expect(indicator).not.toContainText(/compiler assets are cached/i);
    }

    // Going offline updates network state honestly while keeping offline-ready false
    await page.goto('/#/');
    const indicator = page.locator('[data-slot="offline-readiness-indicator"]');
    await context.setOffline(true);
    await expect(indicator).toHaveAttribute('data-online', 'false');
    await expect(indicator).toHaveAttribute('data-offline-ready', 'false');
    await expect(indicator).toContainText('Offline');
    await expect(indicator).not.toContainText(/Working offline \(ready\)/i);

    await context.setOffline(false);
    await expect(indicator).toHaveAttribute('data-online', 'true');
  });
});
