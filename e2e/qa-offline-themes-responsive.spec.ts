import { expect, test } from '@playwright/test';

const ROUTES = ['/#/', '/#/create', '/#/templates', '/#/settings'] as const;

test('RF-170 QA Round 5: Light/dark theme and desktop/mobile responsive sweep with zero overflow, errors, or external requests', async ({
  browser,
}) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ] as const) {
      const context = await browser.newContext({ viewport, colorScheme });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      const externalRequests: string[] = [];

      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('request', (req) => {
        const url = req.url();
        if (url.startsWith('data:') || url.startsWith('blob:')) return;
        const origin = new URL(url).origin;
        if (!origin.startsWith('http://127.0.0.1:')) {
          externalRequests.push(url);
        }
      });

      for (const route of ROUTES) {
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(
          hasOverflow,
          `Horizontal overflow detected on ${route} (${colorScheme} ${viewport.width}x${viewport.height})`,
        ).toBe(false);
      }

      expect(pageErrors).toEqual([]);
      expect(externalRequests).toEqual([]);
      await context.close();
    }
  }
});

test('RF-170 QA Round 5: Full offline edit, local PDF compile, and .tex export work with network disabled', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  // Load the dashboard's lazily loaded offline indicator while online, as the PWA shell cache would.
  await page.goto('/#/');
  await expect(page.locator('[data-slot="offline-readiness-indicator"]')).toBeVisible();
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill('Offline QA Resume');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
  await expect(page.getByRole('heading', { level: 1, name: 'Offline QA Resume' })).toBeVisible();

  // Warm initial PDF viewer/compiler modules while online (matching PWA asset setup), then cut network
  await page.getByRole('button', { name: 'Compile PDF' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Compile anyway' }).click();
  await expect(page.locator('[data-slot="pdf-viewer"]')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 90_000 });

  // Switch completely offline and verify editing, PDF recompile, and .tex download still succeed
  await context.setOffline(true);

  await page.getByLabel('Full name', { exact: true }).fill('Offline User');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

  await page.getByRole('button', { name: 'Compile PDF' }).click();
  await expect(page.locator('[data-slot="pdf-viewer"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 45_000 });

  const texDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export .tex' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
  const texDownload = await texDownloadPromise;
  expect(texDownload.suggestedFilename()).toMatch(/^Offline-QA-Resume-\d{4}-\d{2}-\d{2}\.tex$/);

  // Verify OfflineReadinessIndicator honestly reports Offline status on Dashboard
  await page.goto('/#/');
  await expect(page.locator('[data-slot="offline-readiness-indicator"]')).toHaveAttribute(
    'data-online',
    'false',
  );

  await context.setOffline(false);
});
