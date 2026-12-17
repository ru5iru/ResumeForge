import { expect, test, type Page } from '@playwright/test';

const LONG = 'W'.repeat(200);

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('RF-248: phone layout', () => {
  for (const width of [360, 768]) {
    test(`${width} px: a 200-character title never scrolls the page sideways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto('/#/create');
      await page.getByLabel('Resume title').fill(LONG);
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await overflow(page)).toBe(0);
      for (const route of ['/', '/templates', '/settings']) {
        await page.goto(`/#${route}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.waitForTimeout(500);
        expect(await overflow(page), route).toBe(0);
      }
      await page.goto('/#/');
      await page
        .getByRole('button', { name: /^Delete/ })
        .first()
        .click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    });

    test(`${width} px: every editor control can be focused clear of the Preview bar`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 740 });
      await page.goto('/#/');
      await page.getByRole('button', { name: 'Try a sample resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      const bar = page.locator('[data-slot="mobile-preview-shortcut-bar"]');
      await expect(bar).toBeVisible();
      const covered = await page.evaluate(async () => {
        const barEl = document.querySelector('[data-slot="mobile-preview-shortcut-bar"]')!;
        const form =
          document.querySelector('[data-slot="editor-tabpanel-content"]') ?? document.body;
        const controls = Array.from(
          form.querySelectorAll<HTMLElement>('input, textarea, select, button'),
        ).filter((el) => el.offsetParent !== null && !barEl.contains(el));
        const hidden: string[] = [];
        window.scrollTo(0, 0);
        for (const control of controls) {
          control.scrollIntoView({ block: 'nearest', behavior: 'instant' });
          const box = control.getBoundingClientRect();
          const cover = barEl.getBoundingClientRect();
          // Controls below the bar (content after its container) are not covered by it.
          if (box.bottom > cover.top + 1 && box.top < cover.bottom - 1) {
            hidden.push(control.getAttribute('aria-label') ?? control.textContent ?? control.id);
          }
        }
        return hidden;
      });
      expect(covered).toEqual([]);
    });
  }
});
