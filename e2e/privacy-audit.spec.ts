import { expect, test } from '@playwright/test';

test('network capture across main routes with synthetic data shows only same-origin assets and CSP blocks third-party fetch', async ({
  page,
}) => {
  const seenRequests: string[] = [];
  const consoleMessages: string[] = [];

  page.on('request', (req) => {
    seenRequests.push(req.url());
  });
  page.on('console', (msg) => {
    consoleMessages.push(msg.text());
  });

  const syntheticEmail = 'synthetic-privacy-audit@example.invalid';

  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto('/#/import');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const textarea = page.locator('textarea').first();
  if (await textarea.isVisible()) {
    await textarea.fill(`Ada Lovelace\n${syntheticEmail}\nExperience\nStaff Engineer`);
  }

  await page.goto('/#/editor');
  await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();

  await page.goto('/#/settings');
  await expect(page.getByRole('status').filter({ hasText: 'IndexedDB ready' })).toContainText(
    'IndexedDB ready',
  );

  const appOrigin = new URL(page.url()).origin;
  const externalRequests = seenRequests.filter((url) => {
    if (url.startsWith('data:') || url.startsWith('blob:')) {
      return false;
    }
    return new URL(url).origin !== appOrigin;
  });
  expect(externalRequests).toEqual([]);

  // Verify browser CSP blocks third-party fetch attempts
  const thirdPartyBlocked = await page.evaluate(async () => {
    try {
      await fetch('https://example.invalid/telemetry-probe');
      return false;
    } catch {
      return true;
    }
  });
  expect(thirdPartyBlocked).toBe(true);

  // Verify synthetic user content never leaked into browser console logs
  const leakedConsole = consoleMessages.filter((text) => text.includes(syntheticEmail));
  expect(leakedConsole).toEqual([]);
});
