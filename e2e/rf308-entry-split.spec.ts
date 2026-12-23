import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const INDICATOR = '[data-slot="offline-readiness-indicator"]';

test.describe('RF-308: offline status UI loads after first paint', () => {
  test('the dashboard shows the offline indicator once its chunk has loaded', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator(INDICATOR)).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('if the status chunks cannot load, the page still works and no error screen appears', async ({
    page,
  }) => {
    await page.route(/(OfflineReadinessRegion|AppUpdateRegion)/, (route) => route.abort());
    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create', exact: true })).toBeVisible();
    await expect(page.getByText('Something went wrong')).toHaveCount(0);
    await expect(page.locator(INDICATOR)).toHaveCount(0);

    await page.getByRole('link', { name: 'Create', exact: true }).click();
    await expect(page.locator('#create-resume-title')).toBeVisible();
  });
});
