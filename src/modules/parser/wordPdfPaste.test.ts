import { describe, expect, it } from 'vitest';
import {
  acceptAllUnambiguous,
  createInitialReviewState,
} from '../../components/import/reviewModel';
import { parseResume } from './parseResume';

const WORD_PASTE_FIXTURE = [
  'MAYA\u00A0PATEL',
  'maya.patel@example.invalid\t+1 (555) 234-5678\tLocation: Austin, TX',
  '',
  'EXPERIENCE',
  'Senior Software Engineer\tNorthwind Systems\t2021 - Present',
  '● Led “zero-downtime” migration of the team’s billing service',
  '○ Reduced p95 latency by 35% across core endpoints',
  '▪ Mentored 4 junior engineers on deterministic testing',
  '➢ Automated release verification checks',
  '✓ Maintained 99.95% uptime across 12 releases',
  '– Documented runbooks for on-call responders',
  '',
  'EDUCATION',
  'B.S. Computer Science\tState University\t2016 - 2020',
].join('\n');

const PDF_PASTE_FIXTURE = [
  'ALEX J. RIVERA',
  'alex.rivera@example.invalid | 555\u2013345\u20136789 | https://github.com/alex-example',
  '',
  'WORK EXPERIENCE',
  'Platform Engineer | Harbor Tech | 2020 - 2024',
  '■ Built off\u00ADline-first sync engine for desktop clients',
  '□ Designed schema migration checks\u2026',
].join('\n');

describe('RF-216: Word and PDF pasted text normalization', () => {
  it('extracts name, email, phone, location, and Word bullets without creating a custom section', () => {
    const report = parseResume(WORD_PASTE_FIXTURE);

    // Original raw text stays verbatim for side-by-side review
    expect(report.document.rawText).toBe(WORD_PASTE_FIXTURE);
    expect(report.document.lines[0]?.raw).toBe('MAYA\u00A0PATEL');
    expect(report.document.lines[5]?.raw).toContain('“zero-downtime”');

    // All-caps name must NOT become a custom section
    expect(report.candidates.customSections).toHaveLength(0);

    // Contacts extracted from tab-separated header line
    expect(report.candidates.emails.map((e) => e.value)).toEqual(['maya.patel@example.invalid']);
    expect(report.candidates.phones.map((p) => p.value)).toEqual(['+1 (555) 234-5678']);
    expect(report.candidates.locations.map((l) => l.value)).toEqual(['Austin, TX']);

    // All Word bullet variants extracted with normalized smart punctuation
    expect(report.candidates.experience).toHaveLength(1);
    expect(report.candidates.experience[0]?.bullets.map((b) => b.text)).toEqual([
      'Led "zero-downtime" migration of the team\'s billing service',
      'Reduced p95 latency by 35% across core endpoints',
      'Mentored 4 junior engineers on deterministic testing',
      'Automated release verification checks',
      'Maintained 99.95% uptime across 12 releases',
      'Documented runbooks for on-call responders',
    ]);

    // Review state suggests the all-caps name as ambiguous (never auto-accepted)
    const initial = createInitialReviewState(report);
    expect(initial.fullName.value).toBe('MAYA PATEL');
    expect(initial.fullName.ambiguous).toBe(true);
    expect(initial.fullName.decision).toBe('pending');
    expect(initial.experience[0]?.value.role).toBe('Senior Software Engineer');
    expect(initial.experience[0]?.value.company).toBe('Northwind Systems');
    expect(initial.experience[0]?.ambiguous).toBe(true);
    expect(initial.education[0]?.value.qualification).toBe('B.S. Computer Science');
    expect(initial.education[0]?.value.institution).toBe('State University');

    const afterUnambiguous = acceptAllUnambiguous(initial);
    expect(afterUnambiguous.fullName.decision).toBe('pending');
    expect(afterUnambiguous.email.decision).toBe('accepted');
    expect(afterUnambiguous.phone.decision).toBe('accepted');
  });

  it('handles PDF all-caps name with middle initial, pipe-separated contacts, en-dash phone, and soft hyphens', () => {
    const report = parseResume(PDF_PASTE_FIXTURE);

    expect(report.document.rawText).toBe(PDF_PASTE_FIXTURE);
    expect(report.candidates.customSections).toHaveLength(0);
    expect(report.candidates.emails.map((e) => e.value)).toEqual(['alex.rivera@example.invalid']);
    expect(report.candidates.phones.map((p) => p.value)).toEqual(['555\u2013345\u20136789']);
    expect(report.candidates.urls.map((u) => u.value)).toEqual(['https://github.com/alex-example']);
    expect(report.candidates.experience[0]?.bullets.map((b) => b.text)).toEqual([
      'Built offline-first sync engine for desktop clients',
      'Designed schema migration checks...',
    ]);

    const initial = createInitialReviewState(report);
    expect(initial.fullName.value).toBe('ALEX J. RIVERA');
    expect(initial.fullName.ambiguous).toBe(true);
  });
});
