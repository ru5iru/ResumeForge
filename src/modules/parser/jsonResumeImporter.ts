import type { PartialDate } from '../core';
import type { ContactCandidate } from './contactExtractor';
import type { EducationCandidate } from './educationExtractor';
import type { ExperienceCandidate } from './experienceExtractor';
import type {
  CertificationCandidate,
  SummaryCandidate,
  TextEntryCandidate,
} from './extrasExtractor';
import type { NameCandidate } from './nameExtractor';
import { normalizeParsingCopy, PARSER_RULES_VERSION, type SourceLineRange } from './normalize';
import type { ParseResumeReport, ProvenanceEntry } from './parseResume';
import type { ProjectCandidate } from './projectsExtractor';
import type { SkillGroupCandidate } from './skillsExtractor';

export const MAX_JSON_RESUME_BYTES = 2 * 1024 * 1024; // 2 MiB safety cap

const KNOWN_TOP_LEVEL_KEYS = new Set([
  '$schema',
  'basics',
  'work',
  'volunteer',
  'education',
  'awards',
  'certificates',
  'publications',
  'skills',
  'languages',
  'interests',
  'references',
  'projects',
  'meta',
]);

const KNOWN_BASICS_KEYS = new Set([
  'name',
  'label',
  'image',
  'email',
  'phone',
  'url',
  'website',
  'summary',
  'location',
  'profiles',
]);

const DEFAULT_RANGE: SourceLineRange = { startLine: 1, endLine: 1 };

export type JsonResumeImportResult =
  | {
      readonly ok: true;
      readonly report: ParseResumeReport;
      readonly unknownFields: readonly string[];
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseIsoPartialDate(raw: unknown): PartialDate | undefined {
  const text = asNonEmptyString(raw);
  if (!text) return undefined;
  const match = /^(\d{4})(?:-(\d{1,2}))?/.exec(text);
  if (!match?.[1]) return undefined;
  const year = Number(match[1]);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return undefined;
  if (match[2]) {
    const month = Number(match[2]);
    if (Number.isInteger(month) && month >= 1 && month <= 12) {
      return { year, month };
    }
  }
  return { year };
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => asNonEmptyString(item))
    .filter((item): item is string => item !== null);
}

/**
 * Lazy-loaded JSON Resume (schema 1.0.0) importer (RF-282).
 * Maps basics, work, education, skills, projects, volunteer, languages,
 * certificates, publications, and awards into a canonical ParseResumeReport
 * for the existing review screen, while explicitly listing all unknown fields.
 */
export function parseJsonResumeToReport(rawJson: string): JsonResumeImportResult {
  if (!rawJson || rawJson.trim().length === 0) {
    return { ok: false, error: 'The selected JSON file is empty.' };
  }
  if (new TextEncoder().encode(rawJson).byteLength > MAX_JSON_RESUME_BYTES) {
    return { ok: false, error: 'JSON Resume file exceeds the 2 MiB local import limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'Could not parse JSON Resume: the file contains malformed JSON syntax.',
    };
  }

  const root = asRecord(parsed);
  if (!root) {
    return {
      ok: false,
      error: 'Invalid JSON Resume: expected a top-level JSON object.',
    };
  }

  const unknownFields: string[] = [];
  for (const key of Object.keys(root)) {
    if (!KNOWN_TOP_LEVEL_KEYS.has(key)) {
      unknownFields.push(key);
    }
  }

  const warnings: string[] = [];
  const provenance: ProvenanceEntry[] = [];

  const names: NameCandidate[] = [];
  const emails: ContactCandidate[] = [];
  const phones: ContactCandidate[] = [];
  const urls: ContactCandidate[] = [];
  const locations: ContactCandidate[] = [];
  let summary: SummaryCandidate | null = null;

  // 1. basics
  const basics = asRecord(root.basics);
  if (basics) {
    for (const key of Object.keys(basics)) {
      if (!KNOWN_BASICS_KEYS.has(key)) {
        unknownFields.push(`basics.${key}`);
      }
    }
    const fullName = asNonEmptyString(basics.name);
    if (fullName) {
      names.push({ value: fullName, label: 'basics.name', lineRange: DEFAULT_RANGE });
      provenance.push({ target: 'contact.fullName', lineRange: DEFAULT_RANGE, preview: fullName });
    }
    const email = asNonEmptyString(basics.email);
    if (email) {
      emails.push({ value: email, lineRange: DEFAULT_RANGE });
      provenance.push({ target: 'contact.email', lineRange: DEFAULT_RANGE, preview: email });
    }
    const phone = asNonEmptyString(basics.phone);
    if (phone) {
      phones.push({ value: phone, lineRange: DEFAULT_RANGE });
      provenance.push({ target: 'contact.phone', lineRange: DEFAULT_RANGE, preview: phone });
    }
    const primaryUrl = asNonEmptyString(basics.url) ?? asNonEmptyString(basics.website);
    if (primaryUrl) {
      urls.push({ value: primaryUrl, lineRange: DEFAULT_RANGE });
    }
    if (Array.isArray(basics.profiles)) {
      for (const profileRaw of basics.profiles) {
        const profile = asRecord(profileRaw);
        const profileUrl = profile ? asNonEmptyString(profile.url) : null;
        if (profileUrl) {
          urls.push({ value: profileUrl, lineRange: DEFAULT_RANGE });
        }
      }
    }
    const locObj = asRecord(basics.location);
    if (locObj) {
      const locParts = [
        asNonEmptyString(locObj.city),
        asNonEmptyString(locObj.region),
        asNonEmptyString(locObj.countryCode),
      ].filter((p): p is string => p !== null);
      if (locParts.length > 0) {
        locations.push({ value: locParts.join(', '), lineRange: DEFAULT_RANGE });
      }
    }
    const summaryText = asNonEmptyString(basics.summary);
    if (summaryText) {
      summary = { text: summaryText, lineRange: DEFAULT_RANGE };
    }
  }

  // 2. work -> experience
  const experience: ExperienceCandidate[] = [];
  if (Array.isArray(root.work)) {
    for (const itemRaw of root.work) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const company = asNonEmptyString(item.name) ?? asNonEmptyString(item.company) ?? '';
      const role = asNonEmptyString(item.position) ?? '';
      const location = asNonEmptyString(item.location) ?? undefined;
      const start = parseIsoPartialDate(item.startDate);
      const end = parseIsoPartialDate(item.endDate);
      const current = Boolean(start && !end);
      const bulletTexts = [
        ...(asNonEmptyString(item.summary) ? [asNonEmptyString(item.summary)!] : []),
        ...toStringArray(item.highlights),
      ];
      if (!company && !role && bulletTexts.length === 0) continue;
      experience.push({
        company,
        role,
        ...(location ? { location } : {}),
        ...(start ? { start } : {}),
        ...(end ? { end } : {}),
        current,
        bullets: bulletTexts.map((text) => ({ text, lineRange: DEFAULT_RANGE })),
        unparsedLines: [],
        lineRange: DEFAULT_RANGE,
      });
    }
  }

  // 3. volunteer
  const volunteer: ExperienceCandidate[] = [];
  if (Array.isArray(root.volunteer)) {
    for (const itemRaw of root.volunteer) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const organization = asNonEmptyString(item.organization) ?? '';
      const role = asNonEmptyString(item.position) ?? '';
      const start = parseIsoPartialDate(item.startDate);
      const end = parseIsoPartialDate(item.endDate);
      const current = Boolean(start && !end);
      const bulletTexts = [
        ...(asNonEmptyString(item.summary) ? [asNonEmptyString(item.summary)!] : []),
        ...toStringArray(item.highlights),
      ];
      if (!organization && !role && bulletTexts.length === 0) continue;
      volunteer.push({
        company: organization,
        role,
        ...(start ? { start } : {}),
        ...(end ? { end } : {}),
        current,
        bullets: bulletTexts.map((text) => ({ text, lineRange: DEFAULT_RANGE })),
        unparsedLines: [],
        lineRange: DEFAULT_RANGE,
      });
    }
  }

  // 4. education
  const education: EducationCandidate[] = [];
  if (Array.isArray(root.education)) {
    for (const itemRaw of root.education) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const institution = asNonEmptyString(item.institution) ?? '';
      const qualification = asNonEmptyString(item.studyType) ?? '';
      const field = asNonEmptyString(item.area) ?? undefined;
      const grade = asNonEmptyString(item.score) ?? undefined;
      const start = parseIsoPartialDate(item.startDate);
      const end = parseIsoPartialDate(item.endDate);
      if (!institution && !qualification && !field) continue;
      education.push({
        institution,
        qualification,
        ...(field ? { field } : {}),
        ...(grade ? { grade } : {}),
        ...(start ? { start } : {}),
        ...(end ? { end } : {}),
        unparsedLines: [],
        lineRange: DEFAULT_RANGE,
      });
    }
  }

  // 5. skills
  const skills: SkillGroupCandidate[] = [];
  if (Array.isArray(root.skills)) {
    for (const itemRaw of root.skills) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const label = asNonEmptyString(item.name) ?? 'Skills';
      const items = toStringArray(item.keywords);
      if (items.length === 0 && !asNonEmptyString(item.name)) continue;
      skills.push({ label, items, lineRange: DEFAULT_RANGE });
    }
  }

  // 6. projects
  const projects: ProjectCandidate[] = [];
  if (Array.isArray(root.projects)) {
    for (const itemRaw of root.projects) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const title = asNonEmptyString(item.name) ?? '';
      const description = asNonEmptyString(item.description) ?? undefined;
      const technologies = toStringArray(item.keywords);
      const projUrl = asNonEmptyString(item.url);
      const highlights = toStringArray(item.highlights);
      if (!title && !description && highlights.length === 0) continue;
      projects.push({
        title,
        ...(description ? { description } : {}),
        technologies,
        links: projUrl ? [{ url: projUrl, lineRange: DEFAULT_RANGE }] : [],
        bullets: highlights.map((text) => ({ text, lineRange: DEFAULT_RANGE })),
        unparsedLines: [],
        lineRange: DEFAULT_RANGE,
      });
    }
  }

  // 7. certificates
  const certifications: CertificationCandidate[] = [];
  if (Array.isArray(root.certificates)) {
    for (const itemRaw of root.certificates) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const name = asNonEmptyString(item.name) ?? '';
      if (!name) continue;
      const issuer = asNonEmptyString(item.issuer) ?? undefined;
      const issued = parseIsoPartialDate(item.date);
      const url = asNonEmptyString(item.url) ?? undefined;
      certifications.push({
        name,
        ...(issuer ? { issuer } : {}),
        ...(issued ? { issued } : {}),
        ...(url ? { url } : {}),
        unparsedLines: [],
        lineRange: DEFAULT_RANGE,
      });
    }
  }

  // 8. awards -> achievements
  const achievements: TextEntryCandidate[] = [];
  if (Array.isArray(root.awards)) {
    for (const itemRaw of root.awards) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const parts = [
        asNonEmptyString(item.title),
        asNonEmptyString(item.awarder),
        asNonEmptyString(item.date),
      ].filter((p): p is string => p !== null);
      if (parts.length > 0) {
        achievements.push({ text: parts.join(' — '), lineRange: DEFAULT_RANGE });
      }
    }
  }

  // 9. languages
  const languages: TextEntryCandidate[] = [];
  if (Array.isArray(root.languages)) {
    for (const itemRaw of root.languages) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const lang = asNonEmptyString(item.language);
      const fluency = asNonEmptyString(item.fluency);
      if (lang) {
        languages.push({
          text: fluency ? `${lang} (${fluency})` : lang,
          lineRange: DEFAULT_RANGE,
        });
      }
    }
  }

  // 10. publications
  const publications: TextEntryCandidate[] = [];
  if (Array.isArray(root.publications)) {
    for (const itemRaw of root.publications) {
      const item = asRecord(itemRaw);
      if (!item) continue;
      const parts = [
        asNonEmptyString(item.name),
        asNonEmptyString(item.publisher),
        asNonEmptyString(item.releaseDate),
      ].filter((p): p is string => p !== null);
      if (parts.length > 0) {
        publications.push({ text: parts.join(' — '), lineRange: DEFAULT_RANGE });
      }
    }
  }

  if (unknownFields.length > 0) {
    warnings.push(
      `Unrecognized JSON Resume field(s) listed for review (not imported automatically): ${unknownFields.join(', ')}.`,
    );
  }

  const document = normalizeParsingCopy(rawJson);
  const report: ParseResumeReport = {
    rulesVersion: PARSER_RULES_VERSION,
    document,
    candidates: {
      names,
      emails,
      phones,
      urls,
      locations,
      summary,
      experience,
      education,
      skills,
      projects,
      certifications,
      volunteer,
      achievements,
      languages,
      publications,
      customSections: [],
    },
    provenance,
    mappedLineNumbers: [1],
    unparsedLines: [],
    warnings,
  };

  return { ok: true, report, unknownFields };
}
