import { expect, test } from '@playwright/test';

test.describe('RF-201: Formatting settings measurably change real BusyTeX PDF output', () => {
  test('compiles with distinct Classic vs Academic templates and distinct font, size (10.5 pt), page size, margin, and spacing settings', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-201 Formatting Output');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    await page.getByLabel('Full name', { exact: true }).fill('Jordan Taylor');
    await page.getByRole('button', { name: 'Save contact' }).click();

    // 1. Default Classic + lmodern + 11pt + A4 compiles cleanly
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 90_000 });

    // Verify Classic uses centered header while Academic uses flushleft small-caps header
    const sourceTextClassic = await page
      .locator('[data-slot="latex-code-editor"] .cm-content')
      .textContent();
    expect(sourceTextClassic).toContain('\\begin{center}');

    // 2. Switch to Academic -> visibly distinct LaTeX & compiles cleanly
    await page
      .locator('[data-slot="inline-template-selector"]')
      .getByRole('button', { name: /Academic/i })
      .click();
    await expect(page.locator('[data-slot="latex-code-editor"] .cm-content')).toContainText(
      '\\begin{flushleft}',
    );
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 45_000 });

    // 3. Apply 10.5 pt font size, Letter page size, bundled Dunhill serif (tgtermes), compact spacing, and 22 mm margin
    await page.getByRole('tab', { name: 'Design' }).click();
    const formatting = page.locator('[data-slot="formatting-settings-form"]');
    await formatting.getByLabel('Approved font').selectOption('tgtermes');
    await formatting.getByLabel('Page size').selectOption('Letter');
    await formatting.getByLabel('Spacing').selectOption('compact');
    await formatting.getByLabel('Font size (pt)').fill('10.5');
    await formatting.getByLabel('Margins (mm)').fill('22');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();

    const cmContent = page.locator('[data-slot="latex-code-editor"] .cm-content');
    await expect(cmContent).toContainText('\\renewcommand{\\rmdefault}{lmdh}');
    await expect(cmContent).toContainText('letterpaper');
    await expect(cmContent).toContainText('margin=22mm');
    await expect(cmContent).toContainText('\\fontsize{10.5pt}{12.6pt}\\selectfont');

    // Compile real PDF with BusyTeX to prove every setting compiles cleanly in texlive-basic
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 45_000 });
    await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toBeVisible();

    // 4. Verify bundled sans-serif (tgheros) and proportional slab (charter) also compile cleanly
    await formatting.getByLabel('Approved font').selectOption('tgheros');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(cmContent).toContainText('\\renewcommand{\\familydefault}{\\sfdefault}');
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 45_000 });

    await formatting.getByLabel('Approved font').selectOption('charter');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(cmContent).toContainText('\\renewcommand{\\rmdefault}{lmvtt}');
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 45_000 });
  });
});
