import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

function isPopplerInstalled(): boolean {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

test.describe('RF-274: Real-compile ATS stress check across every registered template at option extremes', () => {
  test('compiles every registered template at extreme font/margin/spacing/paper settings with clean reading order and zero merged tokens', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');

    const results = await page.evaluate(async () => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { BUILTIN_TEMPLATES } = await import('/src/modules/templates/defaultRegistry.ts');
      const { OPTION_EXTREME_SCENARIOS } =
        await import('/src/modules/templates/templateMatrixScenarios.ts');
      const { extractPdfTextByPage } = await import('/src/modules/validation/pdfTextExtractor.ts');
      const { aggregateValidationReport } =
        await import('/src/modules/validation/reportAggregator.ts');

      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });

      const outcomes: Array<{
        templateId: string;
        scenarioName: string;
        status: string;
        pageCount: number;
        atsFailCount: number;
        atsFailures: string[];
        extractedText: string;
        anchors: string[];
        pdfBytes: number[];
      }> = [];

      try {
        await adapter.initialize();
        for (let i = 0; i < BUILTIN_TEMPLATES.length; i += 1) {
          const tpl = BUILTIN_TEMPLATES[i]!;
          const scenario = OPTION_EXTREME_SCENARIOS[i % OPTION_EXTREME_SCENARIOS.length]!;
          const doc = scenario.buildDocument();
          const withTemplate = {
            ...doc,
            layout: { ...doc.layout, templateId: tpl.metadata.id },
          };
          const rendered = tpl.render(withTemplate);
          const compileRes = await adapter.compile({
            jobId: `rf274-${tpl.metadata.id}-${scenario.name}`,
            source: rendered.source,
            timeoutMs: 45_000,
          });
          if (compileRes.status !== 'success') {
            outcomes.push({
              templateId: tpl.metadata.id,
              scenarioName: scenario.name,
              status: compileRes.status,
              pageCount: 0,
              atsFailCount: 1,
              atsFailures: ['compile-failed'],
              extractedText: compileRes.log.slice(-400),
              anchors: [],
              pdfBytes: [],
            });
            continue;
          }
          const extraction = await extractPdfTextByPage(compileRes.pdf);
          const report = aggregateValidationReport({
            resume: withTemplate,
            sourceMode: 'generated',
            extractionResult: extraction,
            pdfHash: '0'.repeat(64),
          });
          const failedChecks = report.checks.filter((c) => c.ruleResult.status === 'fail');
          outcomes.push({
            templateId: tpl.metadata.id,
            scenarioName: scenario.name,
            status: 'success',
            pageCount: extraction.ok ? extraction.extracted.pageCount : 0,
            atsFailCount: failedChecks.length,
            atsFailures: failedChecks.map(
              (c) => `${c.ruleResult.ruleId}: ${c.ruleResult.message} [${c.evidence}]`,
            ),
            extractedText: extraction.ok ? extraction.extracted.fullText : '',
            anchors: [
              withTemplate.contact.fullName,
              'Summary',
              'Experience',
              withTemplate.experience[0]?.role ?? '',
            ].filter(Boolean),
            pdfBytes: Array.from(compileRes.pdf),
          });
        }
      } finally {
        adapter.dispose();
      }
      return outcomes;
    });

    expect(results).toHaveLength(12);

    const hasPoppler = isPopplerInstalled();
    const tempDir = hasPoppler ? mkdtempSync(join(tmpdir(), 'rf274-poppler-')) : null;
    try {
      for (const item of results) {
        expect(item.status, `${item.templateId} (${item.scenarioName}) failed compile`).toBe(
          'success',
        );
        expect(item.pageCount).toBeGreaterThanOrEqual(1);
        expect(
          item.atsFailCount,
          `${item.templateId} (${item.scenarioName}) had ATS failures: ${item.atsFailures.join(' | ')}`,
        ).toBe(0);

        let lastPos = -1;
        for (const anchor of item.anchors) {
          const idx = item.extractedText.indexOf(anchor, lastPos + 1);
          expect(
            idx,
            `${item.templateId} (${item.scenarioName}) missing/reordered anchor "${anchor}"`,
          ).toBeGreaterThan(lastPos);
          lastPos = idx;
        }

        // Compact inline dates must never merge into company/location tokens
        expect(item.extractedText).not.toContain('CA)Apr');
        expect(item.extractedText).not.toContain('Inc.Apr');

        if (hasPoppler && tempDir) {
          const pdfPath = join(tempDir, `${item.templateId}.pdf`);
          writeFileSync(pdfPath, Buffer.from(item.pdfBytes));
          const popplerText = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
          let popplerPos = -1;
          for (const anchor of item.anchors) {
            const idx = popplerText.indexOf(anchor, popplerPos + 1);
            expect(
              idx,
              `Poppler pdftotext for ${item.templateId} missing/reordered "${anchor}"`,
            ).toBeGreaterThan(popplerPos);
            popplerPos = idx;
          }
        }
      }
    } finally {
      if (tempDir) {
        rmSync(tempDir, { recursive: true, force: true });
      }
    }
  });
});
