import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, DOCUMENT_LANGUAGES } from '../core';
import { renderClassicTemplate } from './classicTemplate';
import { DOCUMENT_LANGUAGE_TABLES, getDocumentLanguageStrings } from './documentLanguage';
import { detectUnsupportedLatexScripts } from './scriptScope';

describe('RF-289: per-resume document language setting', () => {
  it('keeps every localized string across all 5 languages within BusyTeX T1/Latin-1 scope', () => {
    for (const code of DOCUMENT_LANGUAGES) {
      const table = getDocumentLanguageStrings(code);
      const allStrings = [
        ...Object.values(table.headings),
        table.present,
        table.gradeLabel,
        table.technologiesLabel,
        ...table.months,
      ].join(' ');
      expect(detectUnsupportedLatexScripts(allStrings)).toEqual([]);
    }
  });

  it('localises headings, Present, months, Grade, and Technologies without altering user facts', () => {
    const doc = createEmptyResumeDocument('Multilingual Resume');
    doc.contact.fullName = 'Jordan Taylor';
    doc.summary = 'Deterministic systems engineer.';
    doc.experience = [
      {
        id: '00000000-0000-4000-8000-000000000201',
        company: 'Northstar Systems',
        role: 'Staff Engineer',
        start: { year: 2022, month: 3 },
        current: true,
        bullets: [{ id: '00000000-0000-4000-8000-000000000202', text: 'Shipped local PDFs.' }],
      },
    ];
    doc.education = [
      {
        id: '00000000-0000-4000-8000-000000000203',
        institution: 'Pacific Institute',
        qualification: 'B.S.',
        field: 'Computer Science',
        grade: '3.9/4.0',
        start: { year: 2018, month: 2 },
        end: { year: 2021, month: 12 },
      },
    ];
    doc.projects = [
      {
        id: '00000000-0000-4000-8000-000000000204',
        title: 'ResumeForge',
        technologies: [
          { id: '00000000-0000-4000-8000-000000000210', text: 'TypeScript' },
          { id: '00000000-0000-4000-8000-000000000211', text: 'LaTeX' },
        ],
        links: [],
        bullets: [],
      },
    ];

    const en = renderClassicTemplate(doc).source;
    expect(en).toContain('Experience');
    expect(en).toContain('Mar 2022 -- Present');
    expect(en).toContain('Grade: 3.9/4.0');
    expect(en).toContain('Technologies: TypeScript, LaTeX');

    const fr = renderClassicTemplate({ ...doc, layout: { ...doc.layout, language: 'fr' } }).source;
    expect(fr).toContain('Expérience');
    expect(fr).toContain('Formation');
    expect(fr).toContain('Mars 2022 -- Présent');
    expect(fr).toContain('Févr 2018 -- Déc 2021');
    expect(fr).toContain('Mention: 3.9/4.0');
    expect(fr).toContain('Jordan Taylor');
    expect(fr).toContain('Deterministic systems engineer.');

    const de = renderClassicTemplate({ ...doc, layout: { ...doc.layout, language: 'de' } }).source;
    expect(de).toContain('Berufserfahrung');
    expect(de).toContain('Mär 2022 -- Heute');
    expect(de).toContain('Note: 3.9/4.0');
    expect(de).toContain('Technologien: TypeScript, LaTeX');

    const es = renderClassicTemplate({ ...doc, layout: { ...doc.layout, language: 'es' } }).source;
    expect(es).toContain('Educación');
    expect(es).toContain('Actualidad');
    expect(es).toContain('Calificación: 3.9/4.0');
    expect(es).toContain('Tecnologías: TypeScript, LaTeX');

    const pt = renderClassicTemplate({ ...doc, layout: { ...doc.layout, language: 'pt' } }).source;
    expect(pt).toContain('Experiência');
    expect(pt).toContain('Formação');
    expect(pt).toContain('Fev 2018 -- Dez 2021');
    expect(pt).toContain('Atual');

    expect(Object.keys(DOCUMENT_LANGUAGE_TABLES)).toEqual(['en', 'es', 'fr', 'de', 'pt']);
  });
});
