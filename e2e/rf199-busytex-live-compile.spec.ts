import { expect, test } from '@playwright/test';

test.describe('RF-199: Real BusyTeX WebAssembly PDF compilation in browser', () => {
  test('compiles structured resume, custom macro + tabular table, and surfaces real pdflatex error diagnostics', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('BusyTeX Live Compile');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // 1. Fill Contact and compile real PDF with BusyTeX pdfLaTeX
    await page.getByLabel('Full name', { exact: true }).fill('Jordan Taylor');
    await page.getByLabel('Email', { exact: true }).fill('jordan@example.invalid');
    await page.getByRole('button', { name: 'Save contact' }).click();

    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled();

    // 2. Switch to custom LaTeX with a custom macro + tabular table -> compiles cleanly with real pdfLaTeX
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    const cmContent = page.locator('[data-slot="latex-code-editor"] .cm-content');
    await cmContent.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(
      [
        '\\documentclass[11pt,a4paper]{article}',
        '\\newcommand{\\rfbadge}[1]{\\textbf{#1}}',
        '\\begin{document}',
        '\\rfbadge{Macro Rendered OK}',
        '\\begin{tabular}{ll}',
        'Skill & Level \\\\',
        'TypeScript & Expert \\\\',
        '\\end{tabular}',
        '\\end{document}',
      ].join('\n'),
    );
    await page.getByRole('button', { name: 'Save custom LaTeX' }).click();
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled();

    // 3. Introduce an undefined LaTeX command -> real pdflatex error diagnostic surfaces with line number
    await cmContent.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(
      [
        '\\documentclass{article}',
        '\\begin{document}',
        'Hello',
        '\\undefinedcommandrf199',
        '\\end{document}',
      ].join('\n'),
    );
    await page.getByRole('button', { name: 'Save custom LaTeX' }).click();
    await page.getByRole('button', { name: 'Compile PDF' }).click();

    const diagnostics = page.locator('[data-slot="compile-diagnostics"]');
    await expect(diagnostics).toBeVisible({ timeout: 45_000 });
    await expect(diagnostics).toContainText(/Undefined control sequence/i);
  });
});
