import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.describe('RF-236: Plain-language restore and backup wording', () => {
  test('explains corrupt and wrong-format files plainly, focuses the restore preview with local date and mode impact, and offers a safety backup before Replace all', async ({
    page,
  }) => {
    // 1. Create a resume and export a real backup
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('RF-236 Backup Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.goto('/#/settings');
    const fileInput = page.getByLabel('Import backup JSON file');

    // 2. Malformed JSON -> plain-language error, never "Unexpected token"
    await fileInput.setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{not valid json'),
    });
    const alert = page.locator('[data-slot="backup-restore-section"] [role="alert"]');
    await expect(alert).toContainText(/not readable JSON/i);
    await expect(alert).toContainText(/\.json backup file exported from ResumeForge/i);
    await expect(alert).not.toContainText(/Unexpected token/i);

    // 3. Valid JSON but wrong format -> plain-language error, never "resumeforge-backup"
    await fileInput.setInputFiles({
      name: 'other-app.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ hello: 'world' })),
    });
    await expect(alert).toContainText(/not a ResumeForge backup/i);
    await expect(alert).not.toContainText('resumeforge-backup');

    // 4. Export a real full backup and re-import it -> preview gets focus, shows readable scope/date, per-mode impact, and safety backup button on Replace all
    const exportPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export full backup (JSON)' }).click();
    const exportDownload = await exportPromise;
    const backupPath = await exportDownload.path();
    expect(backupPath).toBeTruthy();
    const backupBytes = readFileSync(backupPath!);

    await fileInput.setInputFiles({
      name: exportDownload.suggestedFilename(),
      mimeType: 'application/json',
      buffer: backupBytes,
    });

    const preview = page.locator('[data-slot="restore-preview"]');
    await expect(preview).toBeVisible();
    await expect(preview).toBeFocused();
    await expect(preview).toContainText('Full backup');
    await expect(preview).not.toContainText('Scope: full-backup');
    await expect(preview).not.toContainText(/T\d{2}:\d{2}:\d{2}\.\d{3}Z/);

    const impact = preview.locator('[data-slot="restore-mode-impact"]');
    await expect(impact).toContainText(/Will add 0 new resume\(s\), keep 1 existing/i);

    // Switch to Replace all -> impact explains erasure and offers Download safety backup first
    await preview.locator('input[value="replace-all"]').check();
    await expect(impact).toContainText(/Will erase all 1 resume\(s\)/i);
    const safetyDownloadPromise = page.waitForEvent('download');
    await impact.getByRole('button', { name: 'Download safety backup first' }).click();
    const safetyDownload = await safetyDownloadPromise;
    expect(safetyDownload.suggestedFilename()).toMatch(/\.json$/i);
  });
});
