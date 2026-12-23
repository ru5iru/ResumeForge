import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('RF-310: forced colours and hover states', () => {
  test('forced colours: the current page link, hovered controls and colour swatches stay visible', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/#/create');
    const nav = page.getByRole('navigation').first();
    const current = nav.locator('a[aria-current="page"]');
    await expect(current).toHaveText('Create');
    const other = nav.locator('a:not([aria-current])').first();
    const bg = (l: typeof current) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await bg(current)).not.toBe(await bg(other));
    expect(await current.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');

    // Hovering an unselected control draws an outline; resting state has none.
    expect(await other.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
    await other.hover();
    expect(await other.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.mouse.move(700, 500);

    // Swatches keep their own colour, and the selected one is outlined.
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await page.getByRole('tab', { name: 'Design' }).click();
    const customizer = page.locator('[data-slot="color-customizer"]');
    await customizer.locator('summary').click();
    const midnight = customizer.getByRole('button', { name: /^Midnight #14213D for background$/ });
    await midnight.click();
    expect(await midnight.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      'rgb(20, 33, 61)',
    );
    expect(await midnight.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    const unselected = customizer.getByRole('button', { name: /^White #FFFFFF for background$/ });
    expect(await unselected.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      'rgb(255, 255, 255)',
    );
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`${scheme}: a secondary button changes on hover and returns at rest`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/#/create');
      const sample = page.getByRole('button', { name: 'Try a sample resume' });
      const bg = () => sample.evaluate((el) => getComputedStyle(el).backgroundColor);
      const rest = await bg();
      await sample.hover();
      await expect.poll(bg).not.toBe(rest);
      await page.mouse.move(700, 800);
      await expect.poll(bg).toBe(rest);
    });
  }
});
