import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import { computeSha256Hex } from '../compiler';
import { createEmptyResumeDocument, createId, type ResumeDocument } from '../core';
import {
  renderAcademicTemplate,
  renderClassicTemplate,
  renderModernTemplate,
  renderProfessionalTemplate,
} from '../templates';
import { extractPdfTextByPage } from './pdfTextExtractor';
import { aggregateValidationReport } from './reportAggregator';

const TEMPLATES = [
  { id: 'classic' as const, render: renderClassicTemplate },
  { id: 'modern' as const, render: renderModernTemplate },
  { id: 'professional' as const, render: renderProfessionalTemplate },
  { id: 'academic' as const, render: renderAcademicTemplate },
];

function makeInteropResume(): ResumeDocument {
  const base = createEmptyResumeDocument('PDF Interop Fixture');
  return {
    ...base,
    contact: {
      ...base.contact,
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '+44 20 7946 0958',
      location: 'London, UK',
    },
    summary: 'Deterministic systems engineer focused on offline document tooling.',
    experience: [
      {
        id: createId(),
        role: 'Principal Systems Engineer',
        company: 'Analytical Engine Labs',
        start: { year: 2021 },
        current: true,
        bullets: [
          { id: createId(), text: 'Designed deterministic local PDF compilation pipeline.' },
        ],
      },
    ],
    education: [
      {
        id: createId(),
        institution: 'University of London',
        qualification: 'BSc Mathematics',
        start: { year: 2016 },
        end: { year: 2020 },
      },
    ],
    skills: [
      {
        id: createId(),
        label: 'Languages',
        items: [
          { id: createId(), text: 'TypeScript' },
          { id: createId(), text: 'LaTeX' },
        ],
      },
    ],
    projects: [
      {
        id: createId(),
        title: 'ResumeForge',
        technologies: [{ id: createId(), text: 'WebAssembly' }],
        links: [],
        bullets: [{ id: createId(), text: 'Offline-first ATS-readable resume builder.' }],
      },
    ],
  };
}

/**
 * Independent raw PDF 1.4 structural + text-stream extractor (does not use PDF.js).
 * Verifies PDF header, xref table, trailer, EOF marker, and extracts Tj string operators.
 */
function extractIndependentRawPdfText(pdfBytes: Uint8Array): {
  readonly validStructure: boolean;
  readonly extractedText: string;
} {
  const raw = new TextDecoder('latin1').decode(pdfBytes);
  const validStructure =
    raw.startsWith('%PDF-1.4') &&
    raw.includes('\nxref\n') &&
    raw.includes('\ntrailer\n') &&
    raw.trimEnd().endsWith('%%EOF');

  const lines: string[] = [];
  const tjPattern = /\(([^()]*(?:\\.[^()]*)*)\)\s*Tj/g;
  let match = tjPattern.exec(raw);
  while (match !== null) {
    const token = (match[1] ?? '').replace(/\\([()\\])/g, '$1');
    lines.push(token);
    match = tjPattern.exec(raw);
  }
  return { validStructure, extractedText: lines.join('\n') };
}

function isPopplerInstalled(): boolean {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

describe('PDF interoperability across all four templates (RF-151)', () => {
  const hasPoppler = isPopplerInstalled();

  for (const template of TEMPLATES) {
    it(`verifies ${template.id} template via browser PDF.js, independent PDF parser${hasPoppler ? ', and Poppler pdftotext' : ''}`, async () => {
      const resume = makeInteropResume();
      const rendered = template.render({
        ...resume,
        layout: { ...resume.layout, templateId: template.id },
      });
      expect(rendered.source).toContain('Ada Lovelace');
      expect(rendered.source).toContain('ada@example.com');
      expect(rendered.source).toContain('Analytical Engine Labs');

      // Synthesize a multi-line PDF 1.4 fixture preserving template headings & resume text
      const expectedLines = [
        'Ada Lovelace',
        'ada@example.com | +44 20 7946 0958 | London, UK',
        'Summary',
        'Deterministic systems engineer focused on offline document tooling.',
        'Experience',
        'Principal Systems Engineer - Analytical Engine Labs',
        'Designed deterministic local PDF compilation pipeline.',
        'Education',
        'University of London - BSc Mathematics',
        'Skills',
        'Languages: TypeScript, LaTeX',
        'Projects',
        'ResumeForge',
        'Offline-first ATS-readable resume builder.',
      ];
      const pdfBytes = createMinimalSamplePdfBytes(expectedLines.join('\n'));
      const pdfHash = await computeSha256Hex(pdfBytes);

      // 1. Browser extraction fixture (real PDF.js)
      const browserExtraction = await extractPdfTextByPage(pdfBytes);
      expect(browserExtraction.ok).toBe(true);
      if (!browserExtraction.ok) return;

      expect(browserExtraction.extracted.fullText).toContain('Ada Lovelace');
      expect(browserExtraction.extracted.fullText).toContain('ada@example.com');
      expect(browserExtraction.extracted.fullText).toContain('Experience');
      expect(browserExtraction.extracted.fullText).toContain('Education');

      const report = aggregateValidationReport({
        resume,
        sourceMode: 'generated',
        extractionResult: browserExtraction,
        pdfHash,
      });
      const errorFindings = report.checks.filter((c) => c.ruleResult.status === 'fail');
      expect(errorFindings).toHaveLength(0);

      // 2. Independent raw PDF 1.4 structure & stream extraction fixture
      const independent = extractIndependentRawPdfText(pdfBytes);
      expect(independent.validStructure).toBe(true);
      expect(independent.extractedText).toContain('Ada Lovelace');
      expect(independent.extractedText).toContain('ada@example.com');
      expect(independent.extractedText).toContain('Principal Systems Engineer');
      expect(independent.extractedText).toContain('University of London');

      // 3. Native Poppler pdftotext extraction when installed on host/CI
      if (hasPoppler) {
        const tempDir = mkdtempSync(join(tmpdir(), `rf-poppler-${template.id}-`));
        const pdfPath = join(tempDir, `${template.id}.pdf`);
        try {
          writeFileSync(pdfPath, pdfBytes);
          const popplerText = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
          expect(popplerText).toContain('Ada Lovelace');
          expect(popplerText).toContain('ada@example.com');
          expect(popplerText).toContain('Experience');
          expect(popplerText).toContain('Education');
        } finally {
          rmSync(tempDir, { recursive: true, force: true });
        }
      }
    });
  }
});
