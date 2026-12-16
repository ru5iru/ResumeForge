import { expect, test } from '@playwright/test';

test('live workspace supports creating a resume, exporting .tex, compiling/exporting PDF, ATS checks, and Settings backup', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/#/');

  // RF-165: Dashboard shows live capabilities & offline readiness, no pre-MVP placeholder
  await expect(page.getByText('not implemented yet')).toHaveCount(0);
  await expect(page.locator('[data-slot="offline-readiness-indicator"]')).toBeVisible();

  // Create a resume via /#/create
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill('Staff Systems Engineer');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);

  // RF-161: LaTeX source workspace & .tex download
  const sourceWorkspace = page.locator('[data-slot="editor-source-workspace"]');
  await expect(sourceWorkspace).toBeVisible();
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'generated');

  const texDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export .tex' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
  const texDownload = await texDownloadPromise;
  expect(texDownload.suggestedFilename()).toMatch(
    /^Staff-Systems-Engineer-\d{4}-\d{2}-\d{2}\.tex$/,
  );

  // Switch to custom LaTeX mode and verify mode changes without losing resume
  await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'custom');
  await sourceWorkspace.getByRole('button', { name: 'Return to generated mode' }).click();
  await expect(sourceWorkspace).toHaveAttribute('data-source-mode', 'generated');

  // RF-162 & RF-163: Compile PDF, verify preview & ATS readability panel, and Export PDF
  const compileBtn = page.getByRole('button', { name: 'Compile PDF' });
  const exportPdfBtn = page.getByRole('button', { name: 'Export PDF' });
  await expect(exportPdfBtn).toBeDisabled();
  await compileBtn.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Compile anyway' }).click();

  await expect(page.locator('[data-slot="pdf-viewer"]')).toBeVisible({ timeout: 90_000 });
  await expect(exportPdfBtn).toBeEnabled({ timeout: 90_000 });

  const pdfDownloadPromise = page.waitForEvent('download');
  await exportPdfBtn.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
  const pdfDownload = await pdfDownloadPromise;
  expect(pdfDownload.suggestedFilename()).toMatch(
    /^Staff-Systems-Engineer-\d{4}-\d{2}-\d{2}\.pdf$/,
  );

  const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
  await expect(atsPanel).toBeVisible();
  await expect(atsPanel.locator('[data-slot="ats-validation-disclaimer"]')).toBeVisible();
  await expect(atsPanel.locator('[data-slot="ats-validation-checks"]')).toBeVisible();

  // RF-164: Settings workspace backup export + storage settings
  await page.goto('/#/settings');
  await expect(page.locator('[data-slot="settings-workspace"]')).toBeVisible();
  await expect(page.locator('[data-slot="settings-plaintext-warning"]')).toBeVisible();
  await expect(page.locator('[data-slot="storage-settings-panel"]')).toBeVisible();

  const backupDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export full backup (JSON)' }).click();
  const backupDownload = await backupDownloadPromise;
  expect(backupDownload.suggestedFilename()).toMatch(/\.json$/i);

  // Delete all remains disabled until explicit confirmation
  await expect(page.getByRole('button', { name: 'Delete all local data' })).toBeDisabled();
});
