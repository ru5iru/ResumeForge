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

test.describe('RF-270: Compact template gallery, layout defaults, real compile, and ATS extraction', () => {
  test('lists Compact on Templates page, applies 10pt/14mm/compact defaults, and compiles sample resume with clean reading order and unmerged inline dates', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. Create sample resume from Dashboard
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 2. Visit Templates page, verify Compact card + 420px thumbnail, and apply Compact
    await page.getByRole('link', { name: 'Templates' }).click();
    await expect(page).toHaveURL(/#\/templates$/);
    const compactCard = page.locator('[data-slot="template-card"][data-template-id="compact"]');
    await expect(compactCard).toBeVisible();
    const previewImg = compactCard.locator('[data-slot="template-compiled-preview"]');
    await previewImg.scrollIntoViewIfNeeded();
    await expect
      .poll(() => previewImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBe(420);

    await compactCard.getByRole('button', { name: 'Use Compact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Applied compact/i })).toBeVisible();
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 3. Verify Design tab reflects Compact defaults: 10 pt, 14 mm margins, compact spacing
    await page.getByRole('tab', { name: 'Design' }).click();
    const form = page.locator('[data-slot="formatting-settings-form"]');
    await expect(form.getByLabel('Font size (pt)')).toHaveValue('10');
    await expect(form.getByLabel('Margins (mm)')).toHaveValue('14');
    await expect(form.getByLabel('Spacing')).toHaveValue('compact');

    // 4. Compile real PDF via BusyTeX and inspect ATS reading order & token separation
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

    // Sequential reading order on sample resume
    const orderedAnchors = [
      'Jordan Taylor',
      'Summary',
      'Experience',
      'Staff Software Engineer',
      'Northstar Systems',
      'Jan 2022',
      'Software Engineer',
      'Cascade Tooling',
      'Jun 2019',
      'Skills',
      'Languages',
    ];
    let lastPos = -1;
    for (const anchor of orderedAnchors) {
      const idx = extracted.indexOf(anchor, lastPos + 1);
      expect(idx, `Missing or out-of-order anchor "${anchor}" in Compact ATS text`).toBeGreaterThan(
        lastPos,
      );
      lastPos = idx;
    }

    // No merged tokens between company/location and inline right-aligned dates
    expect(extracted).not.toContain('SystemsJan');
    expect(extracted).not.toContain('ToolingJun');
    expect(extracted).toMatch(/Northstar Systems\s+Jan 2022/);
    expect(extracted).toMatch(/Cascade Tooling\s+Jun 2019/);

    // 5. Export real PDF and check %PDF- + optional Poppler pdftotext
    const dlPromise = page.waitForEvent('download');
    await exportBtn.click();
    const dl = await dlPromise;
    const dlPath = await dl.path();
    expect(dlPath).not.toBeNull();
    const pdfBytes = readFileSync(dlPath!);
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    if (isPopplerInstalled() && dlPath) {
      const popplerText = execFileSync('pdftotext', [dlPath, '-'], { encoding: 'utf8' });
      expect(popplerText).toMatch(/Northstar Systems\s+Jan 2022/);
      expect(popplerText).toMatch(/Cascade Tooling\s+Jun 2019/);
    }
  });
});
