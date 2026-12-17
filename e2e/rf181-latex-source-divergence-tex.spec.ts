import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

async function downloadTex(page: import('@playwright/test').Page): Promise<string> {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export .tex' }).click();
  const exportAnyway = page.getByRole('dialog').getByRole('button', { name: 'Export anyway' });
  if (await exportAnyway.isVisible().catch(() => false)) {
    await exportAnyway.click();
  }
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  return readFileSync(path!, 'utf8');
}

async function replaceCodeMirrorText(
  page: import('@playwright/test').Page,
  workspace: import('@playwright/test').Locator,
  text: string,
): Promise<void> {
  const cmContent = workspace.locator('.cm-content').first();
  await cmContent.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(text);
}

test.describe('RF-181: LaTeX Source Workspace, Divergence Guard, and .tex Export', () => {
  test('verifies Generated/Custom mode, forbidden \\write18 and path-traversal diagnostics, missing \\end{document}, Divergence Guard Keep/Regenerate, and .tex export', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-181 Source Workspace Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    await page.getByLabel('Full name', { exact: true }).fill('Alan Turing');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    const workspace = page.locator('[data-slot="editor-source-workspace"]');
    await expect(workspace).toHaveAttribute('data-source-mode', 'generated');
    const generatedTex = await downloadTex(page);
    expect(generatedTex).toContain('Alan Turing');

    // Switch to Custom mode and verify CodeMirror editor is interactive
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    await expect(workspace).toHaveAttribute('data-source-mode', 'custom');
    await expect(workspace.locator('.cm-content').first()).toBeVisible();

    // 1. Forbidden shell-escape (\write18) fails closed with diagnostic
    await replaceCodeMirrorText(
      page,
      workspace,
      '\\documentclass{article}\n\\begin{document}\n\\write18{id}\n\\end{document}\n',
    );
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="compile-diagnostics"]')).toContainText(/write18|shell/i);

    // 2. Forbidden path-traversal (\input{/etc/passwd}) fails closed with diagnostic
    await replaceCodeMirrorText(
      page,
      workspace,
      '\\documentclass{article}\n\\begin{document}\n\\input{/etc/passwd}\n\\end{document}\n',
    );
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="compile-diagnostics"]')).toContainText(
      /External or path-traversal/i,
    );

    // 3. Missing \end{document} fails with syntax diagnostic
    await replaceCodeMirrorText(
      page,
      workspace,
      '\\documentclass{article}\n\\begin{document}\nIncomplete',
    );
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.locator('[data-slot="compile-diagnostics"]')).toContainText(
      /Missing \\end\{document\}/i,
    );

    // 4. Valid custom LaTeX persists and is protected by SourceDivergenceGuard
    const validCustom =
      '\\documentclass{article}\n\\begin{document}\nCustom Alan Turing Marker\n\\end{document}\n';
    await replaceCodeMirrorText(page, workspace, validCustom);
    const customTex = await downloadTex(page);
    expect(customTex).toContain('Custom Alan Turing Marker');

    // Structured edit triggers Divergence Guard -> Keep custom source preserves custom text
    await page.getByLabel('Location', { exact: true }).fill('Bletchley Park');
    await page.getByRole('button', { name: 'Save contact' }).click();
    const guard = page.locator('[data-slot="source-divergence-guard"]');
    await expect(guard).toBeVisible();
    await guard.getByRole('button', { name: 'Keep custom source' }).click();
    await expect(guard).toBeHidden();
    expect(await downloadTex(page)).toContain('Custom Alan Turing Marker');

    // Another structured edit -> Regenerate into custom replaces with structured content
    await page.getByLabel('Location', { exact: true }).fill('Manchester, UK');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(guard).toBeVisible();
    await guard.getByRole('button', { name: 'Regenerate into custom' }).click();
    // Hand-written source is replaced only after confirming (RF-246).
    await page.getByRole('button', { name: 'Save a version and replace' }).click();
    await expect(guard).toBeHidden();
    const regeneratedTex = await downloadTex(page);
    expect(regeneratedTex).toContain('Manchester, UK');

    // Return to generated mode
    await workspace.getByRole('button', { name: 'Return to generated mode' }).click();
    await expect(workspace).toHaveAttribute('data-source-mode', 'generated');
  });
});
