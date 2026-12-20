import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-298: Cross-browser smoke subset (open, create, edit, compile PDF, download)', () => {
  test('opens app, creates and edits a resume, compiles a real PDF, and downloads .pdf and .tex', async ({
    page,
  }) => {
    test.setTimeout(150_000);

    // 1. Open
    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1, name: 'ResumeForge' })).toBeVisible();

    // 2. Create
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Cross-Browser Smoke Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 3. Edit Contact + Summary
    await page.getByLabel('Full name', { exact: true }).fill('Jordan Taylor');
    await page.getByLabel('Email', { exact: true }).fill('jordan.taylor@example.invalid');
    await page.getByRole('button', { name: 'Save contact' }).click();

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await page
      .getByLabel('Summary', { exact: true })
      .fill('Verified cross-browser local PDF compilation.');
    await page.getByRole('button', { name: 'Save summary' }).click();

    // 4. Compile one real PDF
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="pdf-viewer"] canvas').first()).toBeVisible({
      timeout: 120_000,
    });
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled();

    // 5. Download .pdf and .tex
    const pdfDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export PDF' }).click();
    const pdfDownload = await pdfDownloadPromise;
    const pdfPath = await pdfDownload.path();
    expect(pdfPath).toBeTruthy();
    const pdfBytes = readFileSync(pdfPath!);
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const texDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    const texDownload = await texDownloadPromise;
    const texPath = await texDownload.path();
    expect(texPath).toBeTruthy();
    const texText = readFileSync(texPath!, 'utf8');
    expect(texText).toContain('Jordan Taylor');
  });
});
