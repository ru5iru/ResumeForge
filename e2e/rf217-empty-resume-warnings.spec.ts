import { expect, test } from '@playwright/test';

test.describe('RF-217: Warn before creating or exporting an empty resume', () => {
  test('confirms before committing an import with no accepted fields', async ({ page }) => {
    await page.goto('/#/import');

    await page.locator('#raw-resume-text').fill('qwerty asdfgh zxcvbn 12345');
    await page.getByRole('button', { name: 'Parse and review text' }).click();
    await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toBeVisible();

    // Clicking commit with zero accepted fields opens confirmation dialog
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Create an empty resume?');

    // Cancel keeps user on the review screen without creating a resume
    await dialog.getByRole('button', { name: 'Go back to review' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/import/);

    // Confirming creates the resume anyway
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Create empty resume' }).click();
    await expect(page).toHaveURL(/#\/editor\//);
  });

  test('warns before compiling or exporting a nameless or sectionless resume and allows Export anyway', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-217 Empty Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Inline incomplete-resume warning is visible in the preview pane
    await expect(page.locator('[data-slot="incomplete-resume-warning"]')).toContainText(
      'Your name is blank.',
    );

    // Clicking Compile PDF on a nameless resume asks for confirmation first
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const compileDialog = page.getByRole('dialog');
    await expect(compileDialog).toBeVisible();
    await expect(compileDialog).toContainText('Your name is blank.');
    await expect(compileDialog).toContainText('All resume sections are empty');
    await compileDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(compileDialog).toHaveCount(0);

    // Export .tex on an empty resume also asks for confirmation before downloading
    await page.getByRole('button', { name: 'Export .tex' }).click();
    const texDialog = page.getByRole('dialog');
    await expect(texDialog).toBeVisible();
    await expect(texDialog).toContainText('Your name is blank.');

    const [texDownload] = await Promise.all([
      page.waitForEvent('download'),
      texDialog.getByRole('button', { name: 'Export anyway' }).click(),
    ]);
    expect(texDownload.suggestedFilename()).toMatch(/\.tex$/);

    // Fill name only (all sections still empty) -> Compile proceeds, Export PDF asks confirmation
    await page.getByLabel('Full name', { exact: true }).fill('Ada Lovelace');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.locator('[data-slot="incomplete-resume-warning"]')).toContainText(
      'All resume sections are empty',
    );

    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const exportPdfBtn = page.getByRole('button', { name: 'Export PDF' });
    await expect(exportPdfBtn).toBeEnabled({ timeout: 90_000 });

    await exportPdfBtn.click();
    const pdfDialog = page.getByRole('dialog');
    await expect(pdfDialog).toBeVisible();
    await expect(pdfDialog).toContainText('All resume sections are empty');

    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      pdfDialog.getByRole('button', { name: 'Export anyway' }).click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/);
  });
});
