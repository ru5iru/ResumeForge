import { describe, expect, it } from 'vitest';
import { normalizeParsingCopy } from './normalize';
import { extractProjects } from './projectsExtractor';

describe('extractProjects', () => {
  it('extracts labeled project title, description, technologies, safe links, and bullets', () => {
    const doc = normalizeParsingCopy(
      [
        'Project: ResumeForge',
        'Description: Browser-first LaTeX resume builder',
        'Technologies: TypeScript, C++, .NET, WebAssembly',
        'Link: https://example.invalid/resumeforge',
        '- Compiles TeX offline in a Web Worker',
        '- Validates ATS text extraction locally',
      ].join('\n'),
    );

    const result = extractProjects(doc.lines);
    expect(result.warnings).toEqual([]);
    expect(result.unparsedLines).toEqual([]);
    expect(result.candidates).toEqual([
      {
        title: 'ResumeForge',
        description: 'Browser-first LaTeX resume builder',
        technologies: ['TypeScript', 'C++', '.NET', 'WebAssembly'],
        links: [
          { url: 'https://example.invalid/resumeforge', lineRange: { startLine: 4, endLine: 4 } },
        ],
        bullets: [
          {
            text: 'Compiles TeX offline in a Web Worker',
            lineRange: { startLine: 5, endLine: 5 },
          },
          {
            text: 'Validates ATS text extraction locally',
            lineRange: { startLine: 6, endLine: 6 },
          },
        ],
        unparsedLines: [],
        lineRange: { startLine: 1, endLine: 6 },
      },
    ]);
  });

  it('retains unknown/unlabeled details for manual review and rejects unsafe project links', () => {
    const doc = normalizeParsingCopy(
      [
        'Unlabeled Side Project — Built in 2024',
        'Link: javascript:alert(1)',
        '- Kept bullet in order',
      ].join('\n'),
    );

    const result = extractProjects(doc.lines);
    expect(result.candidates).toHaveLength(1);
    const project = result.candidates[0];
    expect(project?.title).toBe('');
    expect(project?.links).toEqual([]);
    expect(project?.bullets.map((b) => b.text)).toEqual(['Kept bullet in order']);
    expect(project?.unparsedLines.map((l) => l.normalized)).toEqual([
      'Unlabeled Side Project — Built in 2024',
      'Link: javascript:alert(1)',
    ]);
    expect(result.warnings.some((w) => w.includes('unsafe project URL scheme'))).toBe(true);
    expect(result.warnings.some((w) => w.includes('retained for manual review'))).toBe(true);
  });
});
