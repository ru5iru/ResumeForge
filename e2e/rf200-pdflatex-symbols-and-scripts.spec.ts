import { expect, test } from '@playwright/test';

test.describe('RF-200: pdfLaTeX symbol mapping and unsupported script warnings', () => {
  test('compiles Latin-1 names (José Müller) and mapped symbols (€, ≥, →) with BusyTeX, and warns clearly on Sinhala', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Unicode & Symbol Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // 1. Accented Latin-1 name + mapped symbols (€, ≥, →) compile cleanly with BusyTeX pdfLaTeX
    await page.getByLabel('Full name', { exact: true }).fill('José Müller');
    await page.getByRole('button', { name: 'Save contact' }).click();

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await page
      .getByLabel('Summary', { exact: true })
      .fill('Saved €20k/year with ≥ 99.9% uptime → zero incidents.');
    await page.getByRole('button', { name: 'Save summary' }).click();

    await expect(page.locator('[data-slot="pdf-encoding-guard-alert"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled();

    // 2. Sinhala triggers an explicit named warning before compile and is never silently removed
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Contact' })
      .click();
    await page.getByLabel('Full name', { exact: true }).fill('කසුන් පෙරේරා');
    await page.getByRole('button', { name: 'Save contact' }).click();

    const warning = page.locator('[data-slot="pdf-encoding-guard-alert"]');
    await expect(warning).toBeVisible();
    await expect(warning).toContainText('Sinhala');
    await expect(warning).toContainText('ක');
  });
});
