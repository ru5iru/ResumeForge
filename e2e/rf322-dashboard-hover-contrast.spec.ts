import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

for (const scheme of ['dark', 'light'] as const) {
  for (const width of [390, 1440]) {
    test(`RF-322: hovered resume card keeps AA contrast (${scheme}, ${width}px)`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        colorScheme: scheme,
        viewport: { width, height: 900 },
      });
      const page = await context.newPage();
      await page.goto('/#/');
      await page.getByRole('button', { name: 'Try a sample resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      await expect(page.getByRole('heading', { name: /Sample resume/ }).first()).toBeVisible();
      await page.waitForTimeout(1200);
      await page.goto('/#/');
      const card = page.locator('[data-resume-id]').first();
      await expect(card).toBeVisible();
      await card.hover();
      // Let the hover transition finish so axe measures the final colours.
      await page.waitForTimeout(600);
      const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      expect(results.violations).toEqual([]);
      await context.close();
    });
  }
}
