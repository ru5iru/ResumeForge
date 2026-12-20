import { extractContacts, type ContactCandidate } from './contactExtractor';
import { extractEducationBlocks, type EducationCandidate } from './educationExtractor';
import { extractExperienceBlocks, type ExperienceCandidate } from './experienceExtractor';
import {
  extractCertifications,
  extractOptionalListEntries,
  extractSummaryCandidate,
  type CertificationCandidate,
  type SummaryCandidate,
  type TextEntryCandidate,
} from './extrasExtractor';
import { detectSections } from './headings';
import { extractLabeledName, type NameCandidate } from './nameExtractor';
import {
  normalizeParsingCopy,
  PARSER_RULES_VERSION,
  type NormalizedDocument,
  type NormalizedLine,
  type SourceLineRange,
} from './normalize';
import { extractProjects, type ProjectCandidate } from './projectsExtractor';
import { extractSkills, type SkillGroupCandidate } from './skillsExtractor';

export interface CustomSectionCandidate {
  readonly heading: string;
  readonly entries: ReadonlyArray<TextEntryCandidate>;
  readonly lineRange: SourceLineRange;
}

export interface ProvenanceEntry {
  readonly target: string;
  readonly lineRange: SourceLineRange;
  readonly preview: string;
}

export interface ParsedResumeCandidates {
  readonly names: ReadonlyArray<NameCandidate>;
  readonly emails: ReadonlyArray<ContactCandidate>;
  readonly phones: ReadonlyArray<ContactCandidate>;
  readonly urls: ReadonlyArray<ContactCandidate>;
  readonly locations: ReadonlyArray<ContactCandidate>;
  readonly summary: SummaryCandidate | null;
  readonly experience: ReadonlyArray<ExperienceCandidate>;
  readonly education: ReadonlyArray<EducationCandidate>;
  readonly skills: ReadonlyArray<SkillGroupCandidate>;
  readonly projects: ReadonlyArray<ProjectCandidate>;
  readonly certifications: ReadonlyArray<CertificationCandidate>;
  readonly volunteer: ReadonlyArray<ExperienceCandidate>;
  readonly achievements: ReadonlyArray<TextEntryCandidate>;
  readonly languages: ReadonlyArray<TextEntryCandidate>;
  readonly publications: ReadonlyArray<TextEntryCandidate>;
  readonly customSections: ReadonlyArray<CustomSectionCandidate>;
}

export interface ParseResumeReport {
  readonly rulesVersion: typeof PARSER_RULES_VERSION;
  readonly document: NormalizedDocument;
  readonly candidates: ParsedResumeCandidates;
  readonly provenance: ReadonlyArray<ProvenanceEntry>;
  readonly mappedLineNumbers: ReadonlyArray<number>;
  readonly unparsedLines: ReadonlyArray<NormalizedLine>;
  readonly warnings: ReadonlyArray<string>;
}

/**
 * Pure, deterministic, zero-I/O resume parser assembling all candidates, source line provenance,
 * warnings, and unparsed lines. Structurally guarantees every non-blank line in `rawText` is
 * either accounted for in `mappedLineNumbers`/`provenance` or listed in `unparsedLines`.
 */
export function parseResume(rawText: string): ParseResumeReport {
  const document = normalizeParsingCopy(rawText);
  const segmented = detectSections(document);

  const provenance: ProvenanceEntry[] = [];
  const mappedSet = new Set<number>();
  const warnings: string[] = [];

  function markRange(
    target: string,
    lineRange: SourceLineRange,
    preview: string,
    skipLines?: Set<number>,
  ): void {
    provenance.push({ target, lineRange, preview });
    for (let ln = lineRange.startLine; ln <= lineRange.endLine; ln += 1) {
      if (!skipLines?.has(ln)) {
        mappedSet.add(ln);
      }
    }
  }

  // 1. Header lines: explicit labeled name + contacts
  const nameResult = extractLabeledName(segmented.headerLines);
  warnings.push(...nameResult.warnings);
  for (const candidate of nameResult.candidates) {
    markRange('contact.fullName', candidate.lineRange, candidate.value);
  }

  const contactResult = extractContacts(segmented.headerLines);
  warnings.push(...contactResult.warnings);
  for (const email of contactResult.emails) {
    markRange('contact.email', email.lineRange, email.value);
  }
  for (const phone of contactResult.phones) {
    markRange('contact.phone', phone.lineRange, phone.value);
  }
  for (const url of contactResult.urls) {
    markRange('contact.links', url.lineRange, url.value);
  }
  for (const location of contactResult.locations) {
    markRange('contact.location', location.lineRange, location.value);
  }

  // 2. Detected sections
  let summary: SummaryCandidate | null = null;
  const experience: ExperienceCandidate[] = [];
  const education: EducationCandidate[] = [];
  const skills: SkillGroupCandidate[] = [];
  const projects: ProjectCandidate[] = [];
  const certifications: CertificationCandidate[] = [];
  const volunteer: ExperienceCandidate[] = [];
  const achievements: TextEntryCandidate[] = [];
  const languages: TextEntryCandidate[] = [];
  const publications: TextEntryCandidate[] = [];
  const customSections: CustomSectionCandidate[] = [];

  for (const section of segmented.sections) {
    const headingLineNum = section.headingLine.lineNumber;
    markRange(
      section.kind === 'known' ? `heading.${section.sectionKey}` : 'heading.unknown',
      { startLine: headingLineNum, endLine: headingLineNum },
      section.headingText,
    );

    if (section.kind === 'unknown' || section.sectionKey === null) {
      const entries = extractOptionalListEntries(section.bodyLines);
      for (const entry of entries) {
        markRange(`custom:${section.headingText}`, entry.lineRange, entry.text);
      }
      customSections.push({
        heading: section.headingText,
        entries,
        lineRange: section.lineRange,
      });
      warnings.push(
        `Line ${headingLineNum}: Unrecognized heading "${section.headingText}" retained as a custom section candidate for review.`,
      );
      continue;
    }

    switch (section.sectionKey) {
      case 'summary': {
        const extracted = extractSummaryCandidate(section.bodyLines);
        if (extracted) {
          summary = summary
            ? {
                text: `${summary.text}\n${extracted.text}`,
                lineRange: {
                  startLine: summary.lineRange.startLine,
                  endLine: extracted.lineRange.endLine,
                },
              }
            : extracted;
          markRange('summary', extracted.lineRange, extracted.text.slice(0, 80));
        }
        break;
      }
      case 'experience': {
        const extracted = extractExperienceBlocks(section.bodyLines);
        warnings.push(...extracted.warnings);
        for (const block of extracted.candidates) {
          experience.push(block);
          const unparsedNums = new Set(block.unparsedLines.map((l) => l.lineNumber));
          markRange(
            'experience',
            block.lineRange,
            block.company || block.role || 'Experience block',
            unparsedNums,
          );
        }
        break;
      }
      case 'education': {
        const extracted = extractEducationBlocks(section.bodyLines);
        warnings.push(...extracted.warnings);
        for (const block of extracted.candidates) {
          education.push(block);
          const unparsedNums = new Set(block.unparsedLines.map((l) => l.lineNumber));
          markRange(
            'education',
            block.lineRange,
            block.institution || block.qualification || 'Education block',
            unparsedNums,
          );
        }
        break;
      }
      case 'skills': {
        const extracted = extractSkills(section.bodyLines);
        warnings.push(...extracted.warnings);
        for (const group of extracted.groups) {
          skills.push(group);
          markRange('skills', group.lineRange, group.label || group.items.join(', '));
        }
        break;
      }
      case 'projects': {
        const extracted = extractProjects(section.bodyLines);
        warnings.push(...extracted.warnings);
        for (const project of extracted.candidates) {
          projects.push(project);
          const unparsedNums = new Set(project.unparsedLines.map((l) => l.lineNumber));
          markRange('projects', project.lineRange, project.title || 'Project block', unparsedNums);
        }
        break;
      }
      case 'certifications': {
        const extracted = extractCertifications(section.bodyLines);
        warnings.push(...extracted.warnings);
        for (const cert of extracted.candidates) {
          certifications.push(cert);
          const unparsedNums = new Set(cert.unparsedLines.map((l) => l.lineNumber));
          markRange(
            'certifications',
            cert.lineRange,
            cert.name || 'Certification block',
            unparsedNums,
          );
        }
        break;
      }
      case 'volunteer': {
        const extracted = extractExperienceBlocks(section.bodyLines);
        warnings.push(...extracted.warnings);
        for (const block of extracted.candidates) {
          volunteer.push(block);
          const unparsedNums = new Set(block.unparsedLines.map((l) => l.lineNumber));
          markRange(
            'volunteer',
            block.lineRange,
            block.company || block.role || 'Volunteer block',
            unparsedNums,
          );
        }
        break;
      }
      case 'achievements': {
        const entries = extractOptionalListEntries(section.bodyLines);
        for (const entry of entries) {
          achievements.push(entry);
          markRange('achievements', entry.lineRange, entry.text);
        }
        break;
      }
      case 'languages': {
        const entries = extractOptionalListEntries(section.bodyLines);
        for (const entry of entries) {
          languages.push(entry);
          markRange('languages', entry.lineRange, entry.text);
        }
        break;
      }
      case 'publications': {
        const entries = extractOptionalListEntries(section.bodyLines);
        for (const entry of entries) {
          publications.push(entry);
          markRange('publications', entry.lineRange, entry.text);
        }
        break;
      }
    }
  }

  // 3. Final accounting sweep: every non-blank line MUST be mapped OR listed in unparsedLines
  const unparsedLines: NormalizedLine[] = [];
  const mappedLineNumbers: number[] = [];

  for (const line of document.lines) {
    if (line.isBlank) {
      continue;
    }
    if (mappedSet.has(line.lineNumber)) {
      mappedLineNumbers.push(line.lineNumber);
    } else {
      unparsedLines.push(line);
    }
  }

  return {
    rulesVersion: PARSER_RULES_VERSION,
    document,
    candidates: {
      names: nameResult.candidates,
      emails: contactResult.emails,
      phones: contactResult.phones,
      urls: contactResult.urls,
      locations: contactResult.locations,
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
      customSections,
    },
    provenance,
    mappedLineNumbers,
    unparsedLines,
    warnings,
  };
}
