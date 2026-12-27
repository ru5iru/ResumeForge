import { expect, test } from '@playwright/test';

// RF-329: between 640 px and 1365 px the header is two tidy rows (title and actions, then the
// checklist) instead of leaving Rename and Export alone on a second row.
for (const width of [768, 1024, 1280, 1365]) {
  test(`header keeps actions beside the title at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    const bar = page.locator('[data-slot="editor-autosave-bar"] > div').first();
    const checklist = page.locator('[data-slot="first-resume-checklist"]');
    await expect(checklist).toBeVisible();
    const exportBtn = bar.getByRole('button', { name: /^Export/ }).last();
    const rename = bar.getByRole('button', { name: 'Rename' });
    await expect(exportBtn).toBeVisible();
    await expect(rename).toBeVisible();

    const box = async (l: typeof exportBtn) => (await l.boundingBox())!;
    const barBox = (await bar.boundingBox())!;
    const exp = await box(exportBtn);
    const ren = await box(rename);
    const list = await box(checklist);

    // Rename and Export are on the first row (near the top of the bar); the checklist is below them.
    expect(exp.y - barBox.y).toBeLessThan(30);
    expect(ren.y - barBox.y).toBeLessThan(30);
    expect(list.y).toBeGreaterThanOrEqual(exp.y + exp.height - 1);
    expect(list.y).toBeGreaterThanOrEqual(ren.y + ren.height - 1);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
}

test('wide header is unchanged: one row at 1366 px', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  const bar = page.locator('[data-slot="editor-autosave-bar"] > div').first();
  await expect(page.locator('[data-slot="first-resume-checklist"]')).toBeVisible();
  expect((await bar.boundingBox())!.height).toBeLessThan(60);
});
