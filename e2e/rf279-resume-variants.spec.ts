import { expect, test } from '@playwright/test';

test.describe('RF-279: Light resume variants on Dashboard', () => {
  test('duplicates as a grouped variant and leaves a standalone resume when parent is deleted', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Base Engineering CV');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Base Engineering CV' }),
    ).toBeVisible();

    await page.goto('/#/');
    await page.getByRole('button', { name: 'Duplicate Base Engineering CV as variant' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Created variant/i })).toBeVisible();

    // Variant card shows variant badge grouped under parent
    const badge = page.locator('[data-slot="resume-variant-badge"]');
    await expect(badge).toBeVisible();
    await expect(badge).toContainText('Variant');
    await expect(badge).toContainText('Base Engineering CV');

    // Delete parent resume -> variant survives as a standalone resume with no variant badge
    await page.getByRole('button', { name: 'Delete Base Engineering CV', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Delete resume/i })
      .click();

    await expect(badge).toHaveCount(0);
    await expect(
      page.getByRole('heading', { level: 3, name: /Base Engineering CV \(Tailored variant\)/i }),
    ).toBeVisible();
  });
});
