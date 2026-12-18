import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

test('an exported PDF carries the person name as Title and Author', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill('Private working title');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  await page.getByLabel('Full name', { exact: true }).fill('José Núñez');
  await page.getByLabel('Email', { exact: true }).fill('jose@example.invalid');
  await page.getByRole('button', { name: 'Save contact' }).click();

  await page.getByRole('button', { name: 'Compile PDF' }).click();
  await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toBeVisible({ timeout: 90_000 });

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PDF' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
  const path = await (await downloadPromise).path();
  const info = execFileSync('pdfinfo', [path], { encoding: 'utf8' });
  expect(info).toMatch(/^Title:\s+José Núñez - Resume$/m);
  expect(info).toMatch(/^Author:\s+José Núñez$/m);
  expect(info).not.toContain('Private working title');
});
