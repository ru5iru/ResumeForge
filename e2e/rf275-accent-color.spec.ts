import { expect, test } from '@playwright/test';

test.describe('RF-275: Contrast-checked accent colour option', () => {
  test('selects an accent in Design tab, compiles cleanly in BusyTeX, and preserves identical PDF text extraction', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/#/');

    // Open sample resume in editor
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // Verify Accent colour selector is present in Design tab and defaults to 'none'
    await page.getByRole('tab', { name: 'Design' }).click();
    const accentSelect = page.getByLabel('Accent colour');
    await expect(accentSelect).toHaveValue('none');

    // Select Navy accent, save formatting, and compile in real BusyTeX
    await accentSelect.selectOption('navy');
    await page.getByRole('button', { name: 'Save formatting' }).click();
    await expect(accentSelect).toHaveValue('navy');

    await page.getByRole('button', { name: /^Compile PDF$/i }).click();
    await expect(page.locator('canvas').first()).toBeVisible({
      timeout: 45_000,
    });

    // Compare real BusyTeX PDF text extraction for none vs navy vs burgundy across Classic and Modern
    const comparison = await page.evaluate(async () => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { classicTemplate, modernTemplate } = await import('/src/modules/templates/index.ts');
      const { createSyntheticFullResumeFixture } =
        await import('/src/modules/templates/templateTestFixture.ts');
      const { extractPdfTextByPage } = await import('/src/modules/validation/pdfTextExtractor.ts');

      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });

      const base = createSyntheticFullResumeFixture();
      const pairs: Array<{
        templateId: string;
        accent: string;
        status: string;
        text: string;
      }> = [];

      try {
        await adapter.initialize();
        for (const [tpl, accents] of [
          [classicTemplate, ['none', 'burgundy']],
          [modernTemplate, ['none', 'navy']],
        ] as const) {
          for (const accent of accents) {
            const doc = {
              ...base,
              layout: { ...base.layout, templateId: tpl.metadata.id, accent },
            };
            const rendered = tpl.render(doc);
            const res = await adapter.compile({
              jobId: `rf275-${tpl.metadata.id}-${accent}`,
              source: rendered.source,
              timeoutMs: 45_000,
            });
            if (res.status !== 'success') {
              pairs.push({
                templateId: tpl.metadata.id,
                accent,
                status: res.status,
                text: res.log.slice(-300),
              });
              continue;
            }
            const ext = await extractPdfTextByPage(res.pdf);
            pairs.push({
              templateId: tpl.metadata.id,
              accent,
              status: 'success',
              text: ext.ok ? ext.extracted.fullText : '',
            });
          }
        }
      } finally {
        adapter.dispose();
      }
      return pairs;
    });

    for (const entry of comparison) {
      expect(entry.status, `${entry.templateId}/${entry.accent} failed: ${entry.text}`).toBe(
        'success',
      );
      expect(entry.text.length).toBeGreaterThan(100);
    }

    const classicNone = comparison.find((c) => c.templateId === 'classic' && c.accent === 'none');
    const classicBurgundy = comparison.find(
      (c) => c.templateId === 'classic' && c.accent === 'burgundy',
    );
    const modernNone = comparison.find((c) => c.templateId === 'modern' && c.accent === 'none');
    const modernNavy = comparison.find((c) => c.templateId === 'modern' && c.accent === 'navy');

    expect(classicBurgundy?.text).toBe(classicNone?.text);
    expect(modernNavy?.text).toBe(modernNone?.text);
  });
});
