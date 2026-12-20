import type { DocumentLanguage, StandardSectionKey } from '../core';

export interface DocumentLanguageStrings {
  readonly code: DocumentLanguage;
  readonly displayName: string;
  readonly headings: Readonly<Record<StandardSectionKey, string>>;
  readonly present: string;
  readonly gradeLabel: string;
  readonly technologiesLabel: string;
  readonly months: readonly [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
}

/**
 * Per-resume document language tables (RF-289).
 * All accented letters stay strictly within BusyTeX T1/Latin-1 (verified PASS in RF-288).
 */
export const DOCUMENT_LANGUAGE_TABLES: Readonly<Record<DocumentLanguage, DocumentLanguageStrings>> =
  {
    en: {
      code: 'en',
      displayName: 'English',
      headings: {
        summary: 'Summary',
        experience: 'Experience',
        education: 'Education',
        skills: 'Skills',
        projects: 'Projects',
        certifications: 'Certifications',
        volunteer: 'Volunteering & Leadership',
        achievements: 'Achievements',
        languages: 'Languages',
        publications: 'Publications',
      },
      present: 'Present',
      gradeLabel: 'Grade',
      technologiesLabel: 'Technologies',
      months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    },
    es: {
      code: 'es',
      displayName: 'Español (Spanish)',
      headings: {
        summary: 'Resumen',
        experience: 'Experiencia',
        education: 'Educación',
        skills: 'Habilidades',
        projects: 'Proyectos',
        certifications: 'Certificaciones',
        volunteer: 'Voluntariado y liderazgo',
        achievements: 'Logros',
        languages: 'Idiomas',
        publications: 'Publicaciones',
      },
      present: 'Actualidad',
      gradeLabel: 'Calificación',
      technologiesLabel: 'Tecnologías',
      months: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    },
    fr: {
      code: 'fr',
      displayName: 'Français (French)',
      headings: {
        summary: 'Profil',
        experience: 'Expérience',
        education: 'Formation',
        skills: 'Compétences',
        projects: 'Projets',
        certifications: 'Certifications',
        volunteer: 'Bénévolat et leadership',
        achievements: 'Réalisations',
        languages: 'Langues',
        publications: 'Publications',
      },
      present: 'Présent',
      gradeLabel: 'Mention',
      technologiesLabel: 'Technologies',
      months: [
        'Janv',
        'Févr',
        'Mars',
        'Avr',
        'Mai',
        'Juin',
        'Juil',
        'Août',
        'Sept',
        'Oct',
        'Nov',
        'Déc',
      ],
    },
    de: {
      code: 'de',
      displayName: 'Deutsch (German)',
      headings: {
        summary: 'Profil',
        experience: 'Berufserfahrung',
        education: 'Ausbildung',
        skills: 'Kenntnisse',
        projects: 'Projekte',
        certifications: 'Zertifizierungen',
        volunteer: 'Ehrenamt & Führung',
        achievements: 'Erfolge',
        languages: 'Sprachen',
        publications: 'Publikationen',
      },
      present: 'Heute',
      gradeLabel: 'Note',
      technologiesLabel: 'Technologien',
      months: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
    },
    pt: {
      code: 'pt',
      displayName: 'Português (Portuguese)',
      headings: {
        summary: 'Resumo',
        experience: 'Experiência',
        education: 'Formação',
        skills: 'Competências',
        projects: 'Projetos',
        certifications: 'Certificações',
        volunteer: 'Voluntariado e liderança',
        achievements: 'Conquistas',
        languages: 'Idiomas',
        publications: 'Publicações',
      },
      present: 'Atual',
      gradeLabel: 'Nota',
      technologiesLabel: 'Tecnologias',
      months: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
    },
  };

export function getDocumentLanguageStrings(
  language: DocumentLanguage = 'en',
): DocumentLanguageStrings {
  return DOCUMENT_LANGUAGE_TABLES[language] ?? DOCUMENT_LANGUAGE_TABLES.en;
}
