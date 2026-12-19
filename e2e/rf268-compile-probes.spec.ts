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

interface ProbeSpec {
  readonly id: string;
  readonly source: string;
  readonly expectedStatus: 'success' | 'error';
  readonly expectedTokens?: readonly string[];
}

const PROBES: readonly ProbeSpec[] = [
  {
    id: 'color-palette',
    expectedStatus: 'success',
    expectedTokens: ['Ada Lovelace', 'Experience', 'Deterministic Systems'],
    source: [
      '\\documentclass[11pt,a4paper]{article}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{lmodern}',
      '\\usepackage{color}',
      '\\pdfgentounicode=1',
      '\\definecolor{rfnavy}{rgb}{0.106,0.286,0.396}',
      '\\pagestyle{empty}',
      '\\begin{document}',
      '{\\LARGE\\bfseries\\textcolor{rfnavy}{Ada Lovelace}}\\\\',
      '{\\large\\bfseries\\textcolor{rfnavy}{Experience}}\\\\[-0.3em]',
      '{\\color{rfnavy}\\rule{\\linewidth}{0.5pt}}\\\\[0.3em]',
      'Deterministic Systems Engineer',
      '\\end{document}',
    ].join('\n'),
  },
  {
    id: 'itemize-lengths-without-enumitem',
    expectedStatus: 'success',
    expectedTokens: ['Tight bullet alpha', 'Tight bullet beta'],
    source: [
      '\\documentclass[10pt,a4paper]{article}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{lmodern}',
      '\\pdfgentounicode=1',
      '\\pagestyle{empty}',
      '\\begin{document}',
      '{\\setlength{\\topsep}{1pt}\\setlength{\\partopsep}{0pt}\\begin{itemize}\\setlength{\\itemsep}{1pt}\\setlength{\\parskip}{0pt}\\setlength{\\parsep}{0pt}',
      '  \\item Tight bullet alpha',
      '  \\item Tight bullet beta',
      '\\end{itemize}}',
      '\\end{document}',
    ].join('\n'),
  },
  {
    id: 'hspace-hfill-inline-dates',
    expectedStatus: 'success',
    expectedTokens: [
      'Staff Software Engineer',
      'Northstar Systems',
      'Jan 2022',
      'Principal Distributed Storage Architect',
      'Jun 2019',
    ],
    source: [
      '\\documentclass[10pt,a4paper]{article}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{lmodern}',
      '\\usepackage[margin=14mm]{geometry}',
      '\\pdfgentounicode=1',
      '\\setlength{\\parindent}{0pt}',
      '\\pagestyle{empty}',
      '\\begin{document}',
      '\\textbf{Staff Software Engineer} --- Northstar Systems (Seattle, WA)\\hspace{1em}\\hfill {\\itshape Jan 2022 -- Present}\\\\[3pt]',
      '\\textbf{Principal Distributed Storage Architect and Reliability Lead} --- International Synthetic Computing Corporation (San Francisco, CA)\\hspace{1em}\\hfill {\\itshape Jun 2019 -- Dec 2021}',
      '\\end{document}',
    ].join('\n'),
  },
  {
    id: 'texttt-technology-lines',
    expectedStatus: 'success',
    expectedTokens: ['Technologies:', 'TypeScript,', 'WebAssembly,', 'IndexedDB,', 'C++,', 'C#'],
    source: [
      '\\documentclass[10pt,a4paper]{article}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{lmodern}',
      '\\pdfgentounicode=1',
      '\\setlength{\\parindent}{0pt}',
      '\\pagestyle{empty}',
      '\\begin{document}',
      '\\textbf{ResumeForge}\\\\',
      '{\\small\\texttt{Technologies: TypeScript, WebAssembly, IndexedDB, C++, C\\#}}',
      '\\end{document}',
    ].join('\n'),
  },
  {
    id: 'scshape-with-sans',
    expectedStatus: 'success',
    expectedTokens: ['Sans Small Caps Heading', 'Serif Small Caps Heading'],
    source: [
      '\\documentclass[11pt,a4paper]{article}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{lmodern}',
      '\\pdfgentounicode=1',
      '\\pagestyle{empty}',
      '\\begin{document}',
      '{\\sffamily\\large\\scshape\\bfseries Sans Small Caps Heading}\\\\',
      '{\\rmfamily\\large\\scshape\\bfseries Serif Small Caps Heading}',
      '\\end{document}',
    ].join('\n'),
  },
  {
    id: 'latin-extended-characters',
    expectedStatus: 'success',
    expectedTokens: [
      'José',
      'Núñez',
      'Élodie',
      'Müller',
      'Łukasz',
      'Żółć',
      'Søren',
      'Ångström',
      'François',
      'Côté',
      'Jiří',
      'Dvořák',
    ],
    source: [
      '\\documentclass[11pt,a4paper]{article}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{lmodern}',
      '\\pdfgentounicode=1',
      '\\pagestyle{empty}',
      '\\begin{document}',
      'José Núñez · Élodie Müller · Łukasz Żółć · Søren Ångström · François Côté · Jiří Dvořák',
      '\\end{document}',
    ].join('\n'),
  },
  {
    id: 'documentmetadata-tagging-on',
    expectedStatus: 'error',
    source: [
      '\\DocumentMetadata{tagging=on}',
      '\\documentclass[11pt,a4paper]{article}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{lmodern}',
      '\\begin{document}',
      'Tagged PDF probe',
      '\\end{document}',
    ].join('\n'),
  },
];

test.describe('RF-268: BusyTeX LaTeX package and glyph compile probes', () => {
  test('compiles all 7 Phase 23 template constructs in real BusyTeX and verifies PDF extraction', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');

    const probeOutcomes = await page.evaluate(async (probes) => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { extractPdfTextByPage } = await import('/src/modules/validation/pdfTextExtractor.ts');

      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });
      const outcomes: Array<{
        id: string;
        status: string;
        code?: string;
        logExcerpt: string;
        fontWarnings: string[];
        extractedText: string;
        pdfBytes: number[];
      }> = [];

      try {
        for (const probe of probes) {
          await adapter.initialize();
          const res = await adapter.compile({
            jobId: `rf268-${probe.id}`,
            source: probe.source,
            timeoutMs: 45_000,
          });
          const logLines = res.log.split(/\r?\n/);
          const fontWarnings = logLines.filter((l) =>
            /Font Warning|Font shape|LaTeX Warning|! /i.test(l),
          );
          const tailExcerpt = logLines.slice(Math.max(0, logLines.length - 18)).join('\n');
          let extractedText = '';
          let pdfBytes: number[] = [];
          if (res.status === 'success') {
            const ext = await extractPdfTextByPage(res.pdf);
            extractedText = ext.ok ? ext.extracted.fullText : `EXTRACT_ERROR:${ext.error.message}`;
            pdfBytes = Array.from(res.pdf);
          }
          outcomes.push({
            id: probe.id,
            status: res.status,
            ...('code' in res ? { code: res.code } : {}),
            logExcerpt: tailExcerpt,
            fontWarnings,
            extractedText,
            pdfBytes,
          });
        }
      } finally {
        adapter.dispose();
      }
      return outcomes;
    }, PROBES);

    const hasPoppler = isPopplerInstalled();
    const tempDir = hasPoppler ? mkdtempSync(join(tmpdir(), 'rf268-poppler-')) : null;

    try {
      for (const probe of PROBES) {
        const outcome = probeOutcomes.find((o) => o.id === probe.id);
        expect(outcome, `Missing outcome for ${probe.id}`).toBeDefined();
        expect(outcome!.status).toBe(probe.expectedStatus);

        if (probe.id === 'documentmetadata-tagging-on') {
          expect(outcome!.logExcerpt).toContain("File `pdfmanagement-testphase.sty' not found");
        }

        if (probe.expectedStatus === 'success' && probe.expectedTokens) {
          for (const token of probe.expectedTokens) {
            expect(
              outcome!.extractedText,
              `PDF.js extracted text for ${probe.id} missing "${token}"`,
            ).toContain(token);
          }

          // Specific RF-268 check: inline dates with \hspace{1em}\hfill must never merge into company/location text
          if (probe.id === 'hspace-hfill-inline-dates') {
            expect(outcome!.extractedText).not.toContain('WA)Jan');
            expect(outcome!.extractedText).not.toContain('CA)Jun');
          }

          if (hasPoppler && tempDir) {
            const pdfPath = join(tempDir, `${probe.id}.pdf`);
            writeFileSync(pdfPath, Buffer.from(outcome!.pdfBytes));
            const popplerText = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
            for (const token of probe.expectedTokens) {
              expect(popplerText, `Poppler pdftotext for ${probe.id} missing "${token}"`).toContain(
                token,
              );
            }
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
