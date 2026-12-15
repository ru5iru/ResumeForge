import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('RF-169 QA Round 4: ATS extracted-text inspector, backup round-trip, hostile backup rejection, delete-all guard, and multi-tab conflict resolution', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  // 1. Create resume, populate contact & summary, compile PDF, and inspect ATS extracted text
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill('QA Backup Resume');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
  await expect(page.getByRole('heading', { level: 1, name: 'QA Backup Resume' })).toBeVisible();

  await page.getByLabel('Full name', { exact: true }).fill('Alex Rivera');
  await page.getByLabel('Email', { exact: true }).fill('alex.rivera@example.invalid');
  await page.getByLabel('Location', { exact: true }).fill('Seattle, WA');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

  await page.getByRole('button', { name: 'Compile PDF' }).click();
  const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
  await expect(atsPanel.locator('[data-slot="ats-validation-disclaimer"]')).toBeVisible({
    timeout: 90_000,
  });

  await atsPanel.getByRole('button', { name: 'Inspect extracted text' }).click();
  const textInspector = atsPanel.locator('[data-slot="ats-extracted-text-inspector"]');
  await expect(textInspector).toBeVisible();
  await expect(textInspector).toContainText('Alex Rivera');
  await expect(textInspector).toContainText('alex.rivera@example.invalid');
  await atsPanel.getByRole('button', { name: 'Hide extracted text' }).click();
  await expect(textInspector).toBeHidden();

  // 2. Settings: export full JSON backup
  await page.goto('/#/settings');
  await expect(page.locator('[data-slot="settings-workspace"]')).toBeVisible();

  const backupDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export full backup (JSON)' }).click();
  const backupDownload = await backupDownloadPromise;
  const backupPath = await backupDownload.path();
  expect(backupPath).toBeTruthy();
  const backupJson = readFileSync(backupPath!, 'utf8');
  expect(backupJson).toContain('QA Backup Resume');

  // 3. Negative path: hostile / malformed backup JSON rejected without opening RestorePreviewDialog
  const importInput = page.getByLabel('Import backup JSON file');
  await importInput.setInputFiles({
    name: 'hostile.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"evil","version":999}', 'utf8'),
  });
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.locator('[data-slot="restore-preview"]')).toHaveCount(0);

  // 4. StorageSettingsPanel: delete-all requires explicit phrase AND checkbox
  const deleteAllBtn = page.getByRole('button', { name: 'Delete all local data' });
  await expect(deleteAllBtn).toBeDisabled();
  await page.getByLabel('Type DELETE ALL to confirm deleting all local data').fill('DELETE ALL');
  await expect(deleteAllBtn).toBeDisabled();
  await page
    .getByLabel(
      'I understand all local ResumeForge data in this browser will be permanently erased.',
    )
    .check();
  await expect(deleteAllBtn).toBeEnabled();
  await deleteAllBtn.click();
  await expect(page.locator('[data-slot="storage-settings-status"]')).toContainText(
    /permanently erased/i,
  );

  // Confirm dashboard is empty after delete-all
  await page.goto('/#/');
  await expect(page.getByText('No resumes yet')).toBeVisible();

  // 5. Restore backup round-trip via RestorePreviewDialog
  await page.goto('/#/settings');
  await page.getByLabel('Import backup JSON file').setInputFiles({
    name: 'restored-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backupJson, 'utf8'),
  });

  const restorePreview = page.locator('[data-slot="restore-preview"]');
  await expect(restorePreview).toBeVisible();
  await expect(restorePreview.locator('[data-slot="restore-plaintext-warning"]')).toBeVisible();

  const confirmRestoreBtn = restorePreview.getByRole('button', { name: 'Confirm restore' });
  await expect(confirmRestoreBtn).toBeDisabled();
  await restorePreview
    .getByLabel('I confirm that I want to apply this restore mode to my local ResumeForge data.')
    .check();
  await expect(confirmRestoreBtn).toBeEnabled();
  await confirmRestoreBtn.click();
  await expect(restorePreview).toBeHidden();

  // Verify restored resume is back on Dashboard
  await page.goto('/#/');
  const savedList = page.getByRole('list', { name: 'Saved resumes' });
  await expect(savedList).toContainText('QA Backup Resume');
  await savedList.getByRole('link', { name: 'Open editor' }).first().click();
  await page.waitForURL(/#\/editor\//);
  const editorUrl = page.url();

  // 6. Multi-tab conflict resolution: Tab 2 updates revision, Tab 1 saves stale revision -> ConflictResolutionDialog
  const tab2 = await context.newPage();
  await tab2.goto(editorUrl);
  await expect(tab2.getByRole('heading', { level: 1, name: 'QA Backup Resume' })).toBeVisible();
  await tab2.getByLabel('Location', { exact: true }).fill('Denver, CO');
  await tab2.getByRole('button', { name: 'Save contact' }).click();
  await expect(tab2.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();
  await tab2.close();

  // Tab 1 still holds stale revision -> saving triggers ConflictResolutionDialog
  await page.getByLabel('Location', { exact: true }).fill('Boston, MA');
  await page.getByRole('button', { name: 'Save contact' }).click();
  const conflictDialog = page.getByRole('dialog', { name: 'Resume changed in another tab' });
  await expect(conflictDialog).toBeVisible();

  await conflictDialog.getByRole('button', { name: 'Save my edits as a copy' }).click();
  await expect(conflictDialog).toBeHidden();
  await expect(page).not.toHaveURL(editorUrl);
});
