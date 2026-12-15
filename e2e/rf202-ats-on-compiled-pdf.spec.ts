import { expect, test } from '@playwright/test';

const COMPLETENESS = '[data-rule-id="ats.text-completeness"]';

test.describe('RF-202: ATS checks on real BusyTeX-compiled PDFs', () => {
  test('passes completeness on a compiled Latin Extended resume and names the custom-LaTeX cause when text is missing', async ({
    page,
  }) => {
    test.setTimeout(150_000);

    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-202 ATS Compiled');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    await page.getByLabel('Full name', { exact: true }).fill('José Müller');
    await page.getByLabel('Email', { exact: true }).fill('jose.muller@example.invalid');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await page
      .getByRole('textbox', { name: /Summary/i })
      .fill(
        'Principal systems engineer specializing in deterministic compilers and PDF reliability.',
      );
    await page.getByRole('button', { name: 'Save summary' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved summary/i })).toBeVisible();

    // 1. Real compiled PDF: every expected anchor is extracted, so completeness passes
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
    const completeness = atsPanel.locator(COMPLETENESS);
    await expect(completeness).toHaveAttribute('data-status', 'pass', { timeout: 90_000 });
    await expect(completeness).toContainText('Corrective action');
    await expect(completeness).not.toContainText('Check your custom LaTeX');

    await atsPanel.getByRole('button', { name: 'Inspect extracted text' }).click();
    const inspector = atsPanel.locator('[data-slot="ats-extracted-text-inspector"]');
    await expect(inspector).toContainText('José Müller');
    await expect(inspector).toContainText('jose.muller@example.invalid');

    // 2. Negative path: custom LaTeX that omits the contact details -> warning that
    //    points at the custom source (not at ResumeForge-generated LaTeX)
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    const cmContent = page.locator('[data-slot="latex-code-editor"] .cm-content');
    await cmContent.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(
      ['\\documentclass{article}', '\\begin{document}', 'Hello world', '\\end{document}'].join(
        '\n',
      ),
    );
    await page.getByRole('button', { name: 'Save custom LaTeX' }).click();
    await page.getByRole('button', { name: 'Compile PDF' }).click();

    await expect(completeness).toHaveAttribute('data-status', 'warn', { timeout: 90_000 });
    await expect(completeness).toContainText('Check your custom LaTeX');
    await expect(completeness).not.toContainText('ResumeForge generated this LaTeX');
  });
});
