import { expect, test } from '@playwright/test';

interface RepresentativeProbe {
  readonly id: string;
  readonly char: string;
  readonly preambleExtra?: string;
  readonly latexBody?: string;
  readonly expectedStatus: 'success' | 'error';
  readonly expectedExtractedSubstring?: string;
  readonly expectedErrorSubstring?: string;
}

const PROBES: readonly RepresentativeProbe[] = [
  {
    id: 'l1-eacute',
    char: 'é',
    expectedStatus: 'success',
    expectedExtractedSubstring: 'é',
  },
  {
    id: 'lea-polish',
    char: 'Łą',
    expectedStatus: 'success',
    expectedExtractedSubstring: 'Łą',
  },
  {
    id: 'lea-czech-hungarian-turkish',
    char: 'řőğİı',
    expectedStatus: 'success',
    expectedExtractedSubstring: 'řőğİı',
  },
  {
    id: 'lea-baltic-macron',
    char: 'ā',
    expectedStatus: 'success',
    expectedExtractedSubstring: '¯a',
  },
  {
    id: 'leb-romanian-commabelow',
    char: 'ȘșȚț',
    expectedStatus: 'success',
    expectedExtractedSubstring: 'S, s, T, t,',
  },
  {
    id: 'pin-caron',
    char: 'ǎ',
    expectedStatus: 'success',
    expectedExtractedSubstring: 'ˇa',
  },
  {
    id: 'pin-stacked-u',
    char: 'ǖ',
    expectedStatus: 'error',
    expectedErrorSubstring: 'U+01D6',
  },
  {
    id: 'vi-nguyen',
    char: 'ễ',
    expectedStatus: 'error',
    expectedErrorSubstring: 'U+1EC5',
  },
  {
    id: 'fix-t5-missing',
    char: 'ễ',
    preambleExtra: '\\usepackage[T5,T1]{fontenc}',
    latexBody: '{\\fontencoding{T5}\\selectfont Nguy\\~{\\^e}n}',
    expectedStatus: 'error',
    expectedErrorSubstring: "t5enc.def' not found",
  },
];

function buildSource(probe: RepresentativeProbe): string {
  const fontenc = probe.preambleExtra?.includes('fontenc')
    ? probe.preambleExtra
    : '\\usepackage[T1]{fontenc}';
  return [
    '\\documentclass[11pt,a4paper]{article}',
    fontenc,
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{lmodern}',
    '\\pdfgentounicode=1',
    '\\pagestyle{empty}',
    '\\begin{document}',
    `RF288 ${probe.id} ${probe.latexBody ?? probe.char} END`,
    '\\end{document}',
  ].join('\n');
}

test.describe('RF-288: BusyTeX real character coverage spike', () => {
  test('verifies Latin-1, Latin Extended-A, Romanian comma-below, Pinyin, and Vietnamese coverage in real BusyTeX', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/#/');

    const payload = PROBES.map((p) => ({
      ...p,
      source: buildSource(p),
    }));

    const outcomes = await page.evaluate(async (probes) => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { extractPdfTextByPage } = await import('/src/modules/validation/pdfTextExtractor.ts');

      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });

      const out: Array<{
        id: string;
        status: string;
        log: string;
        extractedText: string;
      }> = [];

      try {
        await adapter.initialize();
        for (const p of probes) {
          const res = await adapter.compile({
            jobId: `rf288-${p.id}`,
            source: p.source,
            timeoutMs: 30_000,
          });
          let extractedText = '';
          if (res.status === 'success') {
            const ext = await extractPdfTextByPage(res.pdf);
            extractedText = ext.ok ? ext.extracted.fullText.trim() : `ERR:${ext.error.message}`;
          }
          out.push({ id: p.id, status: res.status, log: res.log, extractedText });
        }
      } finally {
        adapter.dispose();
      }
      return out;
    }, payload);

    for (const probe of PROBES) {
      const result = outcomes.find((o) => o.id === probe.id);
      expect(result, `Missing outcome for ${probe.id}`).toBeDefined();
      expect(result!.status, `Unexpected compile status for ${probe.id}`).toBe(
        probe.expectedStatus,
      );
      if (probe.expectedExtractedSubstring) {
        expect(result!.extractedText).toContain(probe.expectedExtractedSubstring);
      }
      if (probe.expectedErrorSubstring) {
        expect(result!.log).toContain(probe.expectedErrorSubstring);
      }
    }
  });
});
