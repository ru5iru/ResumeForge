import { describe, expect, it } from 'vitest';
import { normalizeParsingCopy } from './normalize';
import { extractSkills, splitSkillTokens } from './skillsExtractor';

describe('extractSkills and splitSkillTokens', () => {
  it('preserves C++, C#, .NET, R&D, Node.js, and parenthesized qualifiers verbatim without inventing skills', () => {
    const tokens = splitSkillTokens(
      'C++, C#, .NET, R&D, Node.js, SQL (PostgreSQL, SQLite) | CI/CD',
    );
    expect(tokens).toEqual([
      'C++',
      'C#',
      '.NET',
      'R&D',
      'Node.js',
      'SQL (PostgreSQL, SQLite)',
      'CI/CD',
    ]);
  });

  it('extracts categorized and uncategorized skill lines with exact line ranges and no invented category labels', () => {
    const doc = normalizeParsingCopy(
      [
        'Languages: C++, C#, TypeScript, .NET',
        '- Domains: R&D; Systems Engineering; Embedded',
        'Docker | Kubernetes | Linux',
      ].join('\n'),
    );

    const result = extractSkills(doc.lines);
    expect(result.warnings).toEqual([]);
    expect(result.unparsedLines).toEqual([]);
    expect(result.groups).toEqual([
      {
        label: 'Languages',
        items: ['C++', 'C#', 'TypeScript', '.NET'],
        lineRange: { startLine: 1, endLine: 1 },
      },
      {
        label: 'Domains',
        items: ['R&D', 'Systems Engineering', 'Embedded'],
        lineRange: { startLine: 2, endLine: 2 },
      },
      {
        label: '',
        items: ['Docker', 'Kubernetes', 'Linux'],
        lineRange: { startLine: 3, endLine: 3 },
      },
    ]);
  });
});
