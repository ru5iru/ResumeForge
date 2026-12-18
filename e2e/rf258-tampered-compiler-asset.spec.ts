import { expect, test } from '@playwright/test';

test('a changed compiler file stops the compile instead of running', async ({ page }) => {
  test.setTimeout(120_000);

  // Serve the pipeline script with one extra byte, as if the host file had been tampered with.
  await page.route('**/compiler/busytex/busytex_pipeline.js', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({
      response,
      body: `${body}\nself.__rfTampered = true;\n`,
    });
  });

  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill('Tampered Asset Resume');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  await page.getByLabel('Full name', { exact: true }).fill('Jordan Taylor');
  await page.getByLabel('Email', { exact: true }).fill('jordan@example.invalid');
  await page.getByRole('button', { name: 'Save contact' }).click();

  await page.getByRole('button', { name: 'Compile PDF' }).click();
  await expect(page.getByText(/failed its integrity check/i).first()).toBeVisible({
    timeout: 90_000,
  });
  await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toHaveCount(0);
});
