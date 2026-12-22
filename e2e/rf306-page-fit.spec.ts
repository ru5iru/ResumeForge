import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('RF-306: the Design form shows the page count after a compile and marks it stale after a change', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);

  await page.getByRole('tab', { name: 'Design' }).click();
  const fit = page.locator('[data-slot="page-fit"]');
  await expect(fit).toContainText('Compile a PDF to see the page count');

  await page.getByRole('tab', { name: 'Content' }).click();
  await page.getByRole('button', { name: 'Compile PDF' }).click();
  await expect(page.locator('canvas[data-slot="pdf-page-canvas"]')).toHaveAttribute(
    'data-rendered',
    'true',
    { timeout: 120_000 },
  );

  await page.getByRole('tab', { name: 'Design' }).click();
  await expect(fit).toContainText(/Last compile: (Fits on 1 page|\d+ pages)/, { timeout: 30_000 });
  await expect(fit).not.toContainText('compile again');

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);

  const formatting = page.locator('[data-slot="formatting-settings-form"]');
  await formatting.getByLabel('Spacing', { exact: true }).selectOption('relaxed');
  await formatting.getByRole('button', { name: 'Save formatting' }).click();
  await expect(fit).toContainText('Settings changed since', { timeout: 15_000 });
});
