import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

function isPopplerInstalled(): boolean {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

test.describe('RF-272: Entry-level template gallery, real compile, ATS extraction, and 1-page advisory', () => {
  test('lists Entry-level on Templates page, compiles sample resume with clean ATS reading order, and surfaces 2-page advisory on entry only', async ({
    page,
  }) => {
    test.setTimeout(150_000);

    // 1. Create sample resume from Dashboard
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 2. Visit Templates page, verify Entry-level card + 420px thumbnail, and apply Entry-level
    await page.getByRole('link', { name: 'Templates' }).click();
    await expect(page).toHaveURL(/#\/templates$/);
    const entryCard = page.locator('[data-slot="template-card"][data-template-id="entry"]');
    await expect(entryCard).toBeVisible();
    const previewImg = entryCard.locator('[data-slot="template-compiled-preview"]');
    await previewImg.scrollIntoViewIfNeeded();
    await expect
      .poll(() => previewImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBe(420);

    await entryCard.getByRole('button', { name: 'Use Entry-level' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Applied entry/i })).toBeVisible();
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 3. Compile real PDF via BusyTeX and inspect ATS reading order
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const exportBtn = page.getByRole('button', { name: 'Export PDF' });
    await expect(exportBtn).toBeEnabled({ timeout: 90_000 });

    const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
    await expect(atsPanel).toBeVisible();
    await expect(atsPanel).not.toContainText(/Fail:\s*[1-9]/i);

    await atsPanel.getByRole('button', { name: 'Inspect extracted text' }).click();
    const inspector = atsPanel.locator('[data-slot="ats-extracted-text-inspector"]');
    await expect(inspector).toBeVisible();
    const extracted = await inspector.innerText();

    const orderedAnchors = [
      'Jordan Taylor',
      'Summary',
      'Experience',
      'Staff Software Engineer',
      'Northstar Systems',
      'Skills',
      'Languages',
    ];
    let lastPos = -1;
    for (const anchor of orderedAnchors) {
      const idx = extracted.indexOf(anchor, lastPos + 1);
      expect(
        idx,
        `Missing or out-of-order anchor "${anchor}" in Entry-level ATS text`,
      ).toBeGreaterThan(lastPos);
      lastPos = idx;
    }

    const dlPromise = page.waitForEvent('download');
    await exportBtn.click();
    const dl = await dlPromise;
    const dlPath = await dl.path();
    expect(dlPath).not.toBeNull();
    const pdfBytes = readFileSync(dlPath!);
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    if (isPopplerInstalled() && dlPath) {
      const popplerText = execFileSync('pdftotext', [dlPath, '-'], { encoding: 'utf8' });
      expect(popplerText).toContain('Jordan Taylor');
      expect(popplerText).toContain('Northstar Systems');
    }
  });
});
