import {
  getNonEmptyItems,
  toCustomSectionKey,
  type ResumeDocument,
  type SectionKey,
  type SourceMode,
} from '../core';
import { resolveRenderableSections } from '../templates';
import { normalizeForTokenMatch } from './textNormalizer';

export const CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT =
  'Custom LaTeX source mode is active: expected text anchors are derived from structured resume fields and may intentionally differ from hand-edited LaTeX.';

export type ExpectedAnchorCategory = 'contact' | 'heading' | 'entry' | 'bullet';

export interface ExpectedTextAnchor {
  readonly id: string;
  readonly category: ExpectedAnchorCategory;
  readonly sectionKey: SectionKey | 'contact';
  readonly label: string;
  readonly rawText: string;
  readonly normalizedText: string;
}

export interface ExpectedTextModel {
  readonly resumeId: string;
  readonly revision: number;
  readonly sourceMode: SourceMode;
  readonly caveat: string | null;
  readonly visibleSections: readonly SectionKey[];
  readonly anchors: readonly ExpectedTextAnchor[];
}

function pushAnchor(
  anchors: ExpectedTextAnchor[],
  id: string,
  category: ExpectedAnchorCategory,
  sectionKey: SectionKey | 'contact',
  label: string,
  rawText: string | undefined,
): void {
  if (!rawText) {
    return;
  }
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return;
  }
  const normalizedText = normalizeForTokenMatch(trimmed);
  if (normalizedText.length === 0) {
    return;
  }
  anchors.push({
    id,
    category,
    sectionKey,
    label,
    rawText: trimmed,
    normalizedText,
  });
}

/**
 * Builds the canonical expected text model from visible structured fields and
 * headings in `resume.sectionOrder`. Hidden and empty sections are excluded via
 * `resolveRenderableSections()`. When `sourceMode === 'custom'`, attaches an
 * explicit expected-content caveat because hand-edited TeX may intentionally diverge.
 */
export function buildExpectedTextModel(
  resume: ResumeDocument,
  sourceMode: SourceMode = 'generated',
): ExpectedTextModel {
  const anchors: ExpectedTextAnchor[] = [];

  // 1. Contact header fields
  pushAnchor(
    anchors,
    'contact:fullName',
    'contact',
    'contact',
    'Full name',
    resume.contact.fullName,
  );
  pushAnchor(anchors, 'contact:email', 'contact', 'contact', 'Email', resume.contact.email);
  pushAnchor(anchors, 'contact:phone', 'contact', 'contact', 'Phone', resume.contact.phone);
  pushAnchor(
    anchors,
    'contact:location',
    'contact',
    'contact',
    'Location',
    resume.contact.location,
  );
  resume.contact.links.forEach((link, idx) => {
    pushAnchor(
      anchors,
      `contact:link:${idx}`,
      'contact',
      'contact',
      `Contact link ${idx + 1}`,
      link.label || link.url,
    );
  });

  // 2. Visible, non-empty sections in exact sectionOrder (hidden sections excluded)
  const renderable = resolveRenderableSections(resume);
  const visibleSections: SectionKey[] = renderable.map((section) => section.key);

  for (const section of renderable) {
    pushAnchor(
      anchors,
      `heading:${section.key}`,
      'heading',
      section.key,
      `Section heading: ${section.heading}`,
      section.heading,
    );

    switch (section.key) {
      case 'summary':
        pushAnchor(anchors, 'entry:summary', 'entry', 'summary', 'Summary', resume.summary);
        break;

      case 'experience':
        resume.experience.forEach((entry, entryIdx) => {
          pushAnchor(
            anchors,
            `entry:experience:${entryIdx}:role`,
            'entry',
            'experience',
            `Experience ${entryIdx + 1} role`,
            entry.role,
          );
          pushAnchor(
            anchors,
            `entry:experience:${entryIdx}:company`,
            'entry',
            'experience',
            `Experience ${entryIdx + 1} company`,
            entry.company,
          );
          entry.bullets.forEach((bullet, bulletIdx) => {
            pushAnchor(
              anchors,
              `bullet:experience:${entryIdx}:${bulletIdx}`,
              'bullet',
              'experience',
              `Experience ${entryIdx + 1} bullet ${bulletIdx + 1}`,
              bullet.text,
            );
          });
        });
        break;

      case 'education':
        resume.education.forEach((entry, entryIdx) => {
          pushAnchor(
            anchors,
            `entry:education:${entryIdx}:institution`,
            'entry',
            'education',
            `Education ${entryIdx + 1} institution`,
            entry.institution,
          );
          pushAnchor(
            anchors,
            `entry:education:${entryIdx}:qualification`,
            'entry',
            'education',
            `Education ${entryIdx + 1} qualification`,
            entry.qualification,
          );
          pushAnchor(
            anchors,
            `entry:education:${entryIdx}:field`,
            'entry',
            'education',
            `Education ${entryIdx + 1} field`,
            entry.field,
          );
        });
        break;

      case 'skills':
        resume.skills.forEach((category, catIdx) => {
          pushAnchor(
            anchors,
            `entry:skills:${catIdx}:label`,
            'entry',
            'skills',
            `Skill category ${catIdx + 1}`,
            category.label,
          );
          category.items.forEach((item, itemIdx) => {
            pushAnchor(
              anchors,
              `bullet:skills:${catIdx}:${itemIdx}`,
              'bullet',
              'skills',
              `Skill ${catIdx + 1}.${itemIdx + 1}`,
              item.text,
            );
          });
        });
        break;

      case 'projects':
        resume.projects.forEach((project, projIdx) => {
          pushAnchor(
            anchors,
            `entry:projects:${projIdx}:title`,
            'entry',
            'projects',
            `Project ${projIdx + 1} title`,
            project.title,
          );
          project.bullets.forEach((bullet, bulletIdx) => {
            pushAnchor(
              anchors,
              `bullet:projects:${projIdx}:${bulletIdx}`,
              'bullet',
              'projects',
              `Project ${projIdx + 1} bullet ${bulletIdx + 1}`,
              bullet.text,
            );
          });
        });
        break;

      case 'certifications':
        resume.certifications.forEach((cert, certIdx) => {
          pushAnchor(
            anchors,
            `entry:certifications:${certIdx}:name`,
            'entry',
            'certifications',
            `Certification ${certIdx + 1}`,
            cert.name,
          );
          pushAnchor(
            anchors,
            `entry:certifications:${certIdx}:issuer`,
            'entry',
            'certifications',
            `Certification ${certIdx + 1} issuer`,
            cert.issuer,
          );
        });
        break;

      case 'volunteer':
        resume.volunteer.forEach((entry, entryIdx) => {
          pushAnchor(
            anchors,
            `entry:volunteer:${entryIdx}:role`,
            'entry',
            'volunteer',
            `Volunteer ${entryIdx + 1} role`,
            entry.role,
          );
          pushAnchor(
            anchors,
            `entry:volunteer:${entryIdx}:organization`,
            'entry',
            'volunteer',
            `Volunteer ${entryIdx + 1} organization`,
            entry.organization,
          );
          entry.bullets.forEach((bullet, bulletIdx) => {
            pushAnchor(
              anchors,
              `bullet:volunteer:${entryIdx}:${bulletIdx}`,
              'bullet',
              'volunteer',
              `Volunteer ${entryIdx + 1} bullet ${bulletIdx + 1}`,
              bullet.text,
            );
          });
        });
        break;

      case 'achievements':
        getNonEmptyItems(resume.achievements).forEach((item, idx) => {
          pushAnchor(
            anchors,
            `bullet:achievements:${idx}`,
            'bullet',
            'achievements',
            `Achievement ${idx + 1}`,
            item.text,
          );
        });
        break;

      case 'languages':
        getNonEmptyItems(resume.languages).forEach((item, idx) => {
          pushAnchor(
            anchors,
            `bullet:languages:${idx}`,
            'bullet',
            'languages',
            `Language ${idx + 1}`,
            item.text,
          );
        });
        break;

      case 'publications':
        getNonEmptyItems(resume.publications).forEach((item, idx) => {
          pushAnchor(
            anchors,
            `bullet:publications:${idx}`,
            'bullet',
            'publications',
            `Publication ${idx + 1}`,
            item.text,
          );
        });
        break;

      default: {
        const custom = resume.customSections.find(
          (entry) => toCustomSectionKey(entry.id) === section.key,
        );
        if (custom) {
          getNonEmptyItems(custom.entries).forEach((item, idx) => {
            pushAnchor(
              anchors,
              `bullet:${section.key}:${idx}`,
              'bullet',
              section.key,
              `${custom.heading} item ${idx + 1}`,
              item.text,
            );
          });
        }
        break;
      }
    }
  }

  return {
    resumeId: resume.id,
    revision: resume.revision,
    sourceMode,
    caveat: sourceMode === 'custom' ? CUSTOM_SOURCE_EXPECTED_CONTENT_CAVEAT : null,
    visibleSections,
    anchors,
  };
}
