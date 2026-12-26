import { expect, test } from '@playwright/test';

test.describe('RF-325 narrow-width and no-target polish', () => {
  test('Templates page with no resume marks nothing Selected until a template is chosen', async ({
    page,
  }) => {
    await page.goto('/#/templates');
    await expect(page.getByRole('button', { name: /^Use Classic/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Selected' })).toHaveCount(0);
    await expect(page.locator('[data-selected="true"]')).toHaveCount(0);

    await page.getByRole('button', { name: /^Use Modern/ }).click();
    await expect(page.getByRole('button', { name: 'Selected' })).toHaveCount(1);
    await expect(page.locator('[data-selected="true"]')).toHaveCount(1);
  });

  test('Section order rows show full section names at 390 px', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('/#/');
    await page.getByRole('button', { name: /try a sample resume/i }).click();
    await expect(page.getByRole('heading', { name: /sample resume/i }).first()).toBeVisible();
    await page.getByRole('tab', { name: 'Design' }).click();

    const control = page.locator('[data-slot="section-order-controls"]');
    await expect(control).toBeVisible();
    const rows = control.locator('li[data-section-key]');
    expect(await rows.count()).toBeGreaterThan(3);

    // No label is cut off: every name is fully visible (not clipped by text-overflow).
    const clipped = await control
      .locator('li[data-section-key] span.truncate')
      .evaluateAll((els) =>
        els
          .filter((el) => (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth)
          .map((el) => el.textContent),
      );
    expect(clipped).toEqual([]);

    // The icon-only buttons keep their accessible names and keyboard reordering still works.
    const first = rows.first();
    await expect(first.getByRole('button', { name: /^Move down: / })).toBeVisible();
    await expect(first.getByRole('button', { name: /^Move up: / })).toBeDisabled();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
    await context.close();
  });

  test('Section order keeps the visible button text from 640 px up', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto('/#/');
    await page.getByRole('button', { name: /try a sample resume/i }).click();
    await expect(page.getByRole('heading', { name: /sample resume/i }).first()).toBeVisible();
    await page.getByRole('tab', { name: 'Design' }).click();
    const control = page.locator('[data-slot="section-order-controls"]');
    await expect(control.getByText('Move down').first()).toBeVisible();
    await context.close();
  });
});
