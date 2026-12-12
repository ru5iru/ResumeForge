import { expect, test } from '@playwright/test';

test.describe('RF-188: Block silent character loss in PDF export', () => {
  test('blocks PDF export with specific character names for é, €, and Sinhala, and allows plain ASCII', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Unicode Guard Test');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    const fullNameInput = page.getByLabel('Full name', { exact: true });
    const saveContactBtn = page.getByRole('button', { name: 'Save contact' });
    const compileBtn = page.getByRole('button', { name: 'Compile PDF' });
    const exportPdfBtn = page.getByRole('button', { name: 'Export PDF' });
    const guardAlert = page.locator('[data-slot="pdf-encoding-guard-alert"]');

    // 1. Plain ASCII compiles and enables Export PDF
    await fullNameInput.fill('Alex Rivera');
    await saveContactBtn.click();
    await expect(guardAlert).toHaveCount(0);
    await compileBtn.click();
    await expect(page.locator('[data-slot="pdf-viewer"]')).toBeVisible();
    await expect(exportPdfBtn).toBeEnabled();

    // 2. Accented Latin + Euro sign blocks export and lists the exact characters
    await fullNameInput.fill('José €20k');
    await saveContactBtn.click();
    await expect(guardAlert).toBeVisible();
    await expect(guardAlert).toContainText('é');
    await expect(guardAlert).toContainText('€');
    await expect(exportPdfBtn).toBeDisabled();

    await compileBtn.click();
    const diagnostics = page.locator('[data-slot="compile-diagnostics"]');
    await expect(diagnostics).toBeVisible();
    await expect(diagnostics).toContainText('é');
    await expect(diagnostics).toContainText('€');
    await expect(exportPdfBtn).toBeDisabled();

    // 3. Sinhala script also blocks export and names the characters
    await fullNameInput.fill('කසුන්');
    await saveContactBtn.click();
    await expect(guardAlert).toBeVisible();
    await expect(guardAlert).toContainText('ක');
    await expect(exportPdfBtn).toBeDisabled();

    // 4. Returning to plain ASCII clears the guard and allows compiling & exporting again
    await fullNameInput.fill('Alex Rivera');
    await saveContactBtn.click();
    await expect(guardAlert).toHaveCount(0);
    await compileBtn.click();
    await expect(exportPdfBtn).toBeEnabled();
  });
});
