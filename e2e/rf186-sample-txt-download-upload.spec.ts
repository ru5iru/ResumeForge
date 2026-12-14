import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-186: Downloadable editable sample .txt template in Guided Import', () => {
  test('downloads sample .txt, allows editing downloaded content and re-uploading into EditorPage, and works offline with zero external requests', async ({
    page,
    context,
  }) => {
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('data:') || url.startsWith('blob:')) return;
      const origin = new URL(url).origin;
      if (!origin.startsWith('http://127.0.0.1:')) {
        externalRequests.push(url);
      }
    });

    await page.goto('/#/import');

    // 1. Download sample .txt online and verify filename & synthetic contents
    const downloadBtn = page.getByRole('button', { name: 'Download sample .txt' });
    await expect(downloadBtn).toBeVisible();
    await expect(downloadBtn).toBeEnabled();

    const onlineDownloadPromise = page.waitForEvent('download');
    await downloadBtn.click();
    const onlineDownload = await onlineDownloadPromise;
    expect(onlineDownload.suggestedFilename()).toBe('resumeforge-sample-resume.txt');
    const samplePath = await onlineDownload.path();
    expect(samplePath).toBeTruthy();

    const originalSampleText = readFileSync(samplePath!, 'utf8');
    expect(originalSampleText).toContain('Jordan Taylor');
    expect(originalSampleText).toContain('jordan.taylor@example.invalid');

    // 2. Simulate user editing the downloaded sample file and uploading it back
    const editedSampleText = originalSampleText
      .replace('Jordan Taylor', 'Morgan Vance')
      .replace('jordan.taylor@example.invalid', 'morgan.vance@example.invalid')
      .replace('Northstar Systems', 'Helios Computing');

    await page.locator('#txt-resume-upload').setInputFiles({
      name: 'morgan-vance-resume.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(editedSampleText, 'utf8'),
    });

    await expect(
      page.getByRole('status').filter({ hasText: 'Loaded local file: morgan-vance-resume.txt' }),
    ).toBeVisible();
    await expect(page.locator('#raw-resume-text')).toContainText('Morgan Vance');

    // 3. Parse -> review -> commit -> verify edited values in EditorPage across reload
    await page.getByRole('button', { name: /Parse/i }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Review parsed candidates' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
    await page.getByRole('button', { name: 'Accept Full name' }).click();
    await page.getByRole('button', { name: 'Accept Email' }).click();
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    await page.waitForURL(/#\/editor\//);

    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Morgan Vance');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(
      'morgan.vance@example.invalid',
    );

    await page.reload();
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Morgan Vance');

    // 4. Verify Download sample .txt also works completely offline with zero network calls
    await page.goto('/#/import');
    // The import page is code-split: wait until it has downloaded before going offline.
    await expect(page.getByRole('button', { name: 'Download sample .txt' })).toBeVisible();
    await context.setOffline(true);
    const offlineDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download sample .txt' }).click();
    const offlineDownload = await offlineDownloadPromise;
    expect(offlineDownload.suggestedFilename()).toBe('resumeforge-sample-resume.txt');

    expect(externalRequests).toEqual([]);
    await context.setOffline(false);
  });
});
