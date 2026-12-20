import { describe, expect, it } from 'vitest';
import { parseJsonResumeToReport } from './jsonResumeImporter';

describe('RF-282: lazy JSON Resume (schema 1.0.0) importer', () => {
  it('maps basics, work, education, skills, projects, volunteer, languages, certificates, publications and lists unknown fields', () => {
    const sample = JSON.stringify({
      $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
      basics: {
        name: 'Jordan JSON',
        email: 'jordan.json@example.invalid',
        phone: '+1 555-010-0101',
        url: 'https://example.invalid/jjson',
        summary: 'Local-first software architect.',
        location: { city: 'Seattle', region: 'WA' },
        customBioFlag: true,
      },
      work: [
        {
          name: 'Northstar Systems',
          position: 'Staff Engineer',
          startDate: '2021-04',
          highlights: ['Built offline compiler pipeline.'],
        },
      ],
      volunteer: [
        {
          organization: 'Civic Code',
          position: 'Mentor',
          startDate: '2022-01',
          highlights: ['Guided open-source contributors.'],
        },
      ],
      education: [
        {
          institution: 'Pacific State University',
          studyType: 'B.Sc.',
          area: 'Computer Science',
          startDate: '2014',
          endDate: '2018',
          score: '3.9',
        },
      ],
      skills: [{ name: 'Core', keywords: ['TypeScript', 'Rust'] }],
      projects: [
        {
          name: 'ResumeForge',
          description: 'Offline LaTeX resume builder.',
          keywords: ['React', 'WASM'],
          highlights: ['Zero backend calls.'],
        },
      ],
      certificates: [{ name: 'Security Cert', issuer: 'OpenSec', date: '2023-06' }],
      languages: [{ language: 'English', fluency: 'Native' }],
      publications: [{ name: 'Offline TeX', publisher: 'WebConf', releaseDate: '2024' }],
      extraCustomRootKey: 'keep-visible-in-warnings',
    });

    const result = parseJsonResumeToReport(sample);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.report.candidates.names[0]?.value).toBe('Jordan JSON');
    expect(result.report.candidates.emails[0]?.value).toBe('jordan.json@example.invalid');
    expect(result.report.candidates.experience[0]?.company).toBe('Northstar Systems');
    expect(result.report.candidates.volunteer[0]?.company).toBe('Civic Code');
    expect(result.report.candidates.education[0]?.institution).toBe('Pacific State University');
    expect(result.report.candidates.skills[0]?.items).toEqual(['TypeScript', 'Rust']);
    expect(result.report.candidates.projects[0]?.title).toBe('ResumeForge');
    expect(result.report.candidates.certifications[0]?.name).toBe('Security Cert');
    expect(result.report.candidates.languages[0]?.text).toBe('English (Native)');
    expect(result.report.candidates.publications[0]?.text).toContain('Offline TeX');

    // Unknown fields are explicitly listed and warned, never silently dropped
    expect(result.unknownFields).toContain('extraCustomRootKey');
    expect(result.unknownFields).toContain('basics.customBioFlag');
    expect(result.report.warnings.some((w) => w.includes('extraCustomRootKey'))).toBe(true);
  });

  it('rejects malformed JSON and non-object JSON with clear errors', () => {
    const badSyntax = parseJsonResumeToReport('{ not valid json');
    expect(badSyntax.ok).toBe(false);
    if (!badSyntax.ok) {
      expect(badSyntax.error).toMatch(/malformed JSON/i);
    }

    const arrayJson = parseJsonResumeToReport('[1, 2, 3]');
    expect(arrayJson.ok).toBe(false);
    if (!arrayJson.ok) {
      expect(arrayJson.error).toMatch(/top-level JSON object/i);
    }
  });
});
