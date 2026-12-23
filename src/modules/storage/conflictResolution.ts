import { createId, toCustomSectionKey, type ResumeDocument, type SectionKey } from '../core';
import { draftRepository, type DraftRepository } from './draftRepository';
import { resumeRepository, type ResumeRepository, type StorageResult } from './resumeRepository';

export interface ConflictResolutionDeps {
  readonly resumes?: Pick<ResumeRepository, 'get' | 'create'>;
  readonly drafts?: Pick<DraftRepository, 'clearDraft'>;
}

const CONFLICT_COPY_SUFFIX = ' (Conflict Copy)';
const MAX_TITLE_LENGTH = 200;

function createConflictCopyTitle(sourceTitle: string): string {
  const base = sourceTitle.trim().length > 0 ? sourceTitle : 'Untitled Resume';
  const candidate = `${base}${CONFLICT_COPY_SUFFIX}`;
  if (candidate.length <= MAX_TITLE_LENGTH) {
    return candidate;
  }
  return `${base.slice(0, MAX_TITLE_LENGTH - CONFLICT_COPY_SUFFIX.length)}${CONFLICT_COPY_SUFFIX}`;
}

/**
 * Reloads the latest saved revision from IndexedDB and clears any stale local draft.
 */
export async function resolveConflictByReload(
  resumeId: string,
  deps: ConflictResolutionDeps = {},
): Promise<StorageResult<ResumeDocument>> {
  const resumes = deps.resumes ?? resumeRepository;
  const drafts = deps.drafts ?? draftRepository;

  const latest = await resumes.get(resumeId);
  if (!latest.ok) {
    return latest;
  }

  await drafts.clearDraft(resumeId);
  return latest;
}

/**
 * Saves the current tab's unsaved local document as an independent new resume with fresh nested IDs,
 * preserving the other tab's newer saved revision untouched.
 */
export async function resolveConflictByDuplicate(
  localDocument: ResumeDocument,
  deps: ConflictResolutionDeps = {},
): Promise<StorageResult<ResumeDocument>> {
  const resumes = deps.resumes ?? resumeRepository;
  const drafts = deps.drafts ?? draftRepository;

  const cloned = structuredClone(localDocument);
  const customSectionKeyMap = new Map<SectionKey, SectionKey>();

  const customSections = cloned.customSections.map((section) => {
    const newId = createId();
    customSectionKeyMap.set(toCustomSectionKey(section.id), toCustomSectionKey(newId));
    return {
      ...section,
      id: newId,
      entries: section.entries.map((entry) => ({ ...entry, id: createId() })),
    };
  });

  const remapSectionKey = (key: SectionKey): SectionKey => customSectionKeyMap.get(key) ?? key;

  const created = await resumes.create({
    title: createConflictCopyTitle(cloned.title),
    contact: {
      ...cloned.contact,
      links: cloned.contact.links.map((link) => ({ ...link, id: createId() })),
    },
    ...(cloned.summary !== undefined ? { summary: cloned.summary } : {}),
    experience: cloned.experience.map((item) => ({
      ...item,
      id: createId(),
      bullets: item.bullets.map((bullet) => ({ ...bullet, id: createId() })),
    })),
    education: cloned.education.map((item) => ({ ...item, id: createId() })),
    skills: cloned.skills.map((group) => ({
      ...group,
      id: createId(),
      items: group.items.map((item) => ({ ...item, id: createId() })),
    })),
    projects: cloned.projects.map((project) => ({
      ...project,
      id: createId(),
      links: project.links.map((link) => ({ ...link, id: createId() })),
      technologies: project.technologies.map((tech) => ({ ...tech, id: createId() })),
      bullets: project.bullets.map((bullet) => ({ ...bullet, id: createId() })),
    })),
    certifications: cloned.certifications.map((cert) => ({ ...cert, id: createId() })),
    achievements: cloned.achievements.map((item) => ({ ...item, id: createId() })),
    languages: cloned.languages.map((item) => ({ ...item, id: createId() })),
    publications: cloned.publications.map((item) => ({ ...item, id: createId() })),
    customSections,
    sectionOrder: cloned.sectionOrder.map(remapSectionKey),
    hiddenSections: cloned.hiddenSections.map(remapSectionKey),
    layout: { ...cloned.layout },
    ...(cloned.photo ? { photo: { ...cloned.photo } } : {}),
  });

  if (created.ok) {
    await drafts.clearDraft(localDocument.id);
  }

  return created;
}
