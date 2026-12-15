import { expect, test } from '@playwright/test';

test.describe('RF-226: Safe export file names and downloads', () => {
  test('produces ASCII-safe dated .tex and .pdf filenames for accents, quotes, slashes, and emoji', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const accentedTitle = 'José Müller — "Staff" / CV 🚀';

    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill(accentedTitle);
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // Fill contact name + summary so empty-resume guard does not block export
    await page.getByLabel('Full name').fill('José Müller');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await page
      .getByRole('textbox', { name: /Summary/i })
      .fill('Systems engineer building reliable tools.');
    await page.getByRole('button', { name: 'Save summary' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved summary/i })).toBeVisible();

    // Export .tex from the LaTeX source panel
    const texDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    const texDownload = await texDownloadPromise;
    expect(texDownload.suggestedFilename()).toMatch(
      /^Jose-Muller-Staff-CV-\d{4}-\d{2}-\d{2}\.tex$/,
    );
    expect(texDownload.suggestedFilename()).not.toBe('download');

    // Compile and export .pdf
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const exportPdfBtn = page.getByRole('button', { name: 'Export PDF' });
    await expect(exportPdfBtn).toBeEnabled({ timeout: 55_000 });
    const pdfDownloadPromise = page.waitForEvent('download');
    await exportPdfBtn.click();
    const pdfDownload = await pdfDownloadPromise;
    expect(pdfDownload.suggestedFilename()).toMatch(
      /^Jose-Muller-Staff-CV-\d{4}-\d{2}-\d{2}\.pdf$/,
    );
    expect(pdfDownload.suggestedFilename()).not.toBe('download');

    // Readable title remains preserved in the editor chrome
    await expect(page.locator('[data-slot="editor-resume-title"]')).toContainText(accentedTitle);
  });

  test('falls back to resume-YYYY-MM-DD when the title contains only Sinhala or emoji', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('රැකියා විස්තරය 🚀');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByLabel('Full name').fill('Nimal Perera');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await page.getByRole('textbox', { name: /Summary/i }).fill('Frontend developer.');
    await page.getByRole('button', { name: 'Save summary' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved summary/i })).toBeVisible();

    const texDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    const texDownload = await texDownloadPromise;
    expect(texDownload.suggestedFilename()).toMatch(/^resume-\d{4}-\d{2}-\d{2}\.tex$/);
  });
});
