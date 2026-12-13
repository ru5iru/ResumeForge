import type { ResumeDocument } from '../../modules/core';

export interface VersionChange {
  /** Plain-language area name, for example "Experience". */
  readonly area: string;
  /** What differs, written from the point of view of restoring the version. */
  readonly detail: string;
}

const SECTION_LABELS: ReadonlyArray<readonly [keyof ResumeDocument, string, string]> = [
  ['experience', 'Experience', 'roles'],
  ['education', 'Education', 'entries'],
  ['skills', 'Skills', 'categories'],
  ['projects', 'Projects', 'projects'],
  ['certifications', 'Certifications', 'entries'],
  ['achievements', 'Achievements', 'entries'],
  ['languages', 'Languages', 'entries'],
  ['publications', 'Publications', 'entries'],
  ['customSections', 'Custom sections', 'sections'],
];

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function plural(count: number, noun: string): string {
  if (count === 1) {
    return `1 ${noun.endsWith('ies') ? noun.slice(0, -3) + 'y' : noun.replace(/s$/, '')}`;
  }
  return `${count} ${noun}`;
}

function quote(text: string): string {
  const shown = text.length > 60 ? `${text.slice(0, 57)}…` : text;
  return `"${shown}"`;
}

/**
 * Lists what restoring `version` would change in `current`. Identical content returns an empty
 * list. Wording is "now → in this version" so the person sees the effect before restoring.
 */
export function describeVersionChanges(
  current: ResumeDocument,
  version: ResumeDocument,
): VersionChange[] {
  const changes: VersionChange[] = [];

  if (current.title !== version.title) {
    changes.push({
      area: 'Resume name',
      detail: `${quote(current.title)} now → ${quote(version.title)} in this version`,
    });
  }

  const contactKeys = new Set([
    ...Object.keys(current.contact),
    ...Object.keys(version.contact),
  ] as Array<keyof ResumeDocument['contact']>);
  const changedContact = [...contactKeys].filter(
    (key) => !same(current.contact[key], version.contact[key]),
  );
  if (changedContact.length > 0) {
    changes.push({ area: 'Contact', detail: `Differs in: ${changedContact.sort().join(', ')}` });
  }

  const currentSummary = current.summary ?? '';
  const versionSummary = version.summary ?? '';
  if (currentSummary !== versionSummary) {
    changes.push({
      area: 'Summary',
      detail:
        currentSummary === ''
          ? `Empty now → ${versionSummary.length} characters in this version`
          : versionSummary === ''
            ? `${currentSummary.length} characters now → empty in this version`
            : `${currentSummary.length} characters now → ${versionSummary.length} in this version`,
    });
  }

  for (const [key, area, noun] of SECTION_LABELS) {
    const now = current[key] as readonly unknown[];
    const then = version[key] as readonly unknown[];
    if (same(now, then)) continue;
    changes.push({
      area,
      detail:
        now.length === then.length
          ? `${plural(now.length, noun)}, with edited content`
          : `${plural(now.length, noun)} now → ${plural(then.length, noun)} in this version`,
    });
  }

  if (!same(current.sectionOrder, version.sectionOrder)) {
    changes.push({ area: 'Section order', detail: 'Sections appear in a different order' });
  }
  if (!same(current.hiddenSections, version.hiddenSections)) {
    changes.push({ area: 'Hidden sections', detail: 'A different set of sections is hidden' });
  }
  if (!same(current.layout, version.layout)) {
    const layoutKeys = Object.keys(version.layout) as Array<keyof ResumeDocument['layout']>;
    const differing = layoutKeys.filter((k) => !same(current.layout[k], version.layout[k]));
    changes.push({ area: 'Layout', detail: `Differs in: ${differing.sort().join(', ')}` });
  }

  return changes;
}
