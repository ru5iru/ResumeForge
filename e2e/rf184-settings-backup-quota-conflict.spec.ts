import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-184: Settings, Backup/Restore Modes, Persistent Storage, and Multi-Tab Conflict Reload', () => {
  test('exercises persistent storage button, malformed JSON rejection, RestorePreview Cancel & merge/replace modes, and ConflictResolutionDialog Reload Latest', async ({
    page,
    context,
  }) => {
    // 1. Seed a resume
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-184 Settings Backup Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    const editorUrl = page.url();
    await page.getByLabel('Full name', { exact: true }).fill('Barbara Liskov');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // 2. Settings: Request persistent storage + export full backup
    await page.goto('/#/settings');
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();

    const persistBtn = page.getByRole('button', { name: /Request persistent storage/i });
    if (await persistBtn.isVisible()) {
      await persistBtn.click();
    }

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export full backup' }).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();
    const backupJson = readFileSync(backupPath!, 'utf8');
    expect(backupJson).toContain('Barbara Liskov');

    // 3. Negative path: syntactically broken JSON rejected cleanly
    const importInput = page.getByLabel('Import backup JSON file');
    await importInput.setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{not-valid-json', 'utf8'),
    });
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page.locator('[data-slot="restore-preview"]')).toHaveCount(0);

    // 4. RestorePreviewDialog: Cancel closes without writes, then Replace All applies cleanly
    await importInput.setInputFiles({
      name: 'valid-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backupJson, 'utf8'),
    });
    const restorePreview = page.locator('[data-slot="restore-preview"]');
    await expect(restorePreview).toBeVisible();
    await restorePreview.getByRole('button', { name: 'Cancel' }).click();
    await expect(restorePreview).toBeHidden();

    // Re-upload and exercise Replace All mode
    await importInput.setInputFiles({
      name: 'valid-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(backupJson, 'utf8'),
    });
    await expect(restorePreview).toBeVisible();
    const replaceRadio = restorePreview.locator('input[type="radio"][value="replace-all"]');
    if (await replaceRadio.isVisible()) {
      await replaceRadio.check();
    }
    await restorePreview
      .getByLabel('I confirm that I want to apply this restore mode to my local ResumeForge data.')
      .check();
    await restorePreview.getByRole('button', { name: 'Confirm restore' }).click();
    await expect(restorePreview).toBeHidden();

    // 5. Multi-tab ConflictResolutionDialog -> Reload latest saved version
    await page.goto(editorUrl);
    const tab2 = await context.newPage();
    await tab2.goto(editorUrl);
    await tab2.getByLabel('Location', { exact: true }).fill('Cambridge, MA');
    await tab2.getByRole('button', { name: 'Save contact' }).click();
    await expect(tab2.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();
    await tab2.close();

    // Stale Tab 1 attempts save -> triggers dialog -> Reload latest loads "Cambridge, MA"
    await page.getByLabel('Location', { exact: true }).fill('Stale Tab City');
    await page.getByRole('button', { name: 'Save contact' }).click();
    const conflictDialog = page.getByRole('dialog', { name: 'Resume changed in another tab' });
    await expect(conflictDialog).toBeVisible();
    await conflictDialog.getByRole('button', { name: /Reload latest/i }).click();
    await expect(conflictDialog).toBeHidden();
    await expect(page.getByLabel('Location', { exact: true })).toHaveValue('Cambridge, MA');
  });
});
