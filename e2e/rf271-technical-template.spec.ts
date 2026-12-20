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

test.describe('RF-271: Technical template gallery, 40-skill wrap, empty Projects omission, and ATS extraction', () => {
  test('lists Technical on Templates page, applies 10.5pt/16mm defaults, compiles sample resume with visible links and clean ATS order, and wraps 40 skills without margin overflow', async ({
    page,
  }) => {
    test.setTimeout(150_000);

    // 1. Create sample resume from Dashboard
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 2. Visit Templates page, verify Technical card + 420px thumbnail, and apply Technical
    await page.getByRole('link', { name: 'Templates' }).click();
    await expect(page).toHaveURL(/#\/templates$/);
    const techCard = page.locator('[data-slot="template-card"][data-template-id="technical"]');
    await expect(techCard).toBeVisible();
    const previewImg = techCard.locator('[data-slot="template-compiled-preview"]');
    await previewImg.scrollIntoViewIfNeeded();
    await expect
      .poll(() => previewImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBe(420);

    await techCard.getByRole('button', { name: 'Use Technical' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Applied technical/i })).toBeVisible();
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 3. Verify Design tab reflects Technical defaults: 10.5 pt, 16 mm margins, normal spacing
    await page.getByRole('tab', { name: 'Design' }).click();
    const form = page.locator('[data-slot="formatting-settings-form"]');
    await expect(form.getByLabel('Font size (pt)')).toHaveValue('10.5');
    await expect(form.getByLabel('Margins (mm)')).toHaveValue('16');
    await expect(form.getByLabel('Spacing')).toHaveValue('normal');

    // 4. Compile real PDF via BusyTeX and inspect ATS reading order & visible URL extraction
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

    // Visible link URL appears in Technical header; empty Projects section leaves no stray heading
    expect(extracted).toContain('https://example.invalid/jtaylor');
    expect(extracted).not.toContain('Projects');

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
        `Missing or out-of-order anchor "${anchor}" in Technical ATS text`,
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
      expect(popplerText).toContain('https://example.invalid/jtaylor');
      expect(popplerText).not.toContain('Projects');
    }

    // 5. Real-compile verification: 40-item skills category wraps cleanly without Overfull \hbox
    const skillWrapCompile = await page.evaluate(async () => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { createEmptyResumeDocument, createEmptySkillCategory, createId } =
        await import('/src/modules/core/index.ts');
      const { technicalTemplate } = await import('/src/modules/templates/index.ts');
      const { extractPdfTextByPage } = await import('/src/modules/validation/pdfTextExtractor.ts');

      const base = createEmptyResumeDocument('40 Skills Wrap');
      const doc = {
        ...base,
        layout: {
          ...base.layout,
          templateId: 'technical' as const,
          fontSizePt: 10.5,
          marginMm: 16,
        },
        contact: { fullName: 'Ada Lovelace', links: [] },
        skills: [
          {
            ...createEmptySkillCategory(),
            label: 'Technologies',
            items: Array.from({ length: 40 }, (_, i) => ({
              id: createId(),
              text: `TechSkill${i + 1}`,
            })),
          },
        ],
      };
      const source = technicalTemplate.render(doc).source;
      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });
      try {
        await adapter.initialize();
        const res = await adapter.compile({ jobId: 'rf271-40-skills', source, timeoutMs: 45_000 });
        if (res.status !== 'success') {
          return { ok: false, log: res.log, extracted: '' };
        }
        const ext = await extractPdfTextByPage(res.pdf);
        return {
          ok: true,
          hasOverfullHbox: /Overfull \\hbox/.test(res.log),
          extracted: ext.ok ? ext.extracted.fullText : '',
        };
      } finally {
        adapter.dispose();
      }
    });

    expect(skillWrapCompile.ok).toBe(true);
    expect(skillWrapCompile.hasOverfullHbox).toBe(false);
    expect(skillWrapCompile.extracted).toContain('TechSkill1');
    expect(skillWrapCompile.extracted).toContain('TechSkill40');
    expect(skillWrapCompile.extracted).not.toContain('Projects');
  });
});
