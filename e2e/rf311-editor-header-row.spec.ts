import { expect, test } from '@playwright/test';

// RF-311: on common desktop widths the editor header (title, status, checklist, actions) is one row.
for (const width of [1366, 1440, 1600, 1799, 1920, 2560]) {
  test(`editor header stays on one row at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    const bar = page.locator('[data-slot="editor-autosave-bar"] > div').first();
    await expect(bar).toBeVisible();
    // Wait for the first save so the "Updated" text state is settled.
    await expect(page.locator('[data-save-status]').first()).toBeVisible();
    const height = await bar.evaluate((el) => el.getBoundingClientRect().height);
    expect(height).toBeLessThan(60);

    // The timestamp is never lost: it is in the status tooltip below 1800 px and visible above.
    const status = page.locator('[data-save-status]').first();
    if (width >= 1800) {
      await expect(page.locator('[data-slot="autosave-updated"]')).toBeVisible();
    } else {
      await expect(page.locator('[data-slot="autosave-updated"]')).toBeHidden();
      await expect(status).toHaveAttribute('title', /^Updated /);
    }
  });
}
