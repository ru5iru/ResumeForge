import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('RF-168 QA Round 3: LaTeX source, divergence guard resolution, PDF compile, viewer controls, stale-export block, and real .tex/.pdf downloads', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill('QA Source PDF Resume');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
  await expect(page.getByRole('heading', { level: 1, name: 'QA Source PDF Resume' })).toBeVisible();

  await page.getByLabel('Full name', { exact: true }).fill('Alex Rivera');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

  // 1. Export .tex and verify real downloaded bytes
  const sourceWorkspace = page.locator('[data-slot="editor-source-workspace"]');
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'generated');

  const texDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export .tex' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
  const texDownload = await texDownloadPromise;
  expect(texDownload.suggestedFilename()).toMatch(/^QA-Source-PDF-Resume-\d{4}-\d{2}-\d{2}\.tex$/);
  const texPath = await texDownload.path();
  expect(texPath).toBeTruthy();
  const texBytes = readFileSync(texPath!, 'utf8');
  expect(texBytes).toContain('\\begin{document}');
  expect(texBytes).toContain('Alex Rivera');

  // 2. Enter custom LaTeX mode, trigger divergence via structured edit, resolve via keep-custom & regenerate-custom
  await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'custom');

  await page.getByLabel('Full name', { exact: true }).fill('Alex Rivera Updated');
  await page.getByRole('button', { name: 'Save contact' }).click();
  const divergenceGuard = page.locator('[data-slot="source-divergence-guard"]');
  await expect(divergenceGuard).toBeVisible();

  // Keep custom source resolves guard while staying in custom mode
  await divergenceGuard.getByRole('button', { name: 'Keep custom source' }).click();
  await expect(divergenceGuard).toBeHidden();
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'custom');

  // Trigger divergence again and resolve via Regenerate into custom
  await page.getByLabel('Location', { exact: true }).fill('Portland, OR');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(divergenceGuard).toBeVisible();
  await divergenceGuard.getByRole('button', { name: 'Regenerate into custom' }).click();
  // A source you chose to keep is replaced only after confirming (RF-246).
  await page.getByRole('button', { name: 'Save a version and replace' }).click();
  await expect(divergenceGuard).toBeHidden();
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'custom');

  // Return to generated mode
  await sourceWorkspace.getByRole('button', { name: 'Return to generated mode' }).click();
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'generated');

  // 3. Compile PDF, exercise viewer zoom controls, and verify real downloaded %PDF-1.4 bytes
  const compileBtn = page.getByRole('button', { name: 'Compile PDF' });
  const exportPdfBtn = page.getByRole('button', { name: 'Export PDF' });
  await expect(exportPdfBtn).toBeDisabled();

  await compileBtn.click();
  await expect(page.locator('[data-slot="pdf-viewer"]')).toBeVisible({ timeout: 90_000 });
  await expect(exportPdfBtn).toBeEnabled({ timeout: 90_000 });

  const zoomLabel = page.getByLabel('Current zoom level');
  await expect(zoomLabel).toHaveText('100%');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoomLabel).not.toHaveText('100%');
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(zoomLabel).toHaveText('100%');

  const pdfDownloadPromise = page.waitForEvent('download');
  await exportPdfBtn.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
  const pdfDownload = await pdfDownloadPromise;
  expect(pdfDownload.suggestedFilename()).toMatch(/^QA-Source-PDF-Resume-\d{4}-\d{2}-\d{2}\.pdf$/);
  const pdfPath = await pdfDownload.path();
  expect(pdfPath).toBeTruthy();
  const pdfBytes = readFileSync(pdfPath!);
  expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(pdfBytes.byteLength).toBeGreaterThan(200);

  // 4. Negative path: editing structured fields after compile marks preview outdated and blocks Export PDF
  await page.getByLabel('Location', { exact: true }).fill('Austin, TX');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.locator('[data-slot="outdated-preview-banner"]')).toBeVisible();
  await expect(exportPdfBtn).toBeDisabled();
});
