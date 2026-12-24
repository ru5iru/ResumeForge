import {
  createDefaultLayoutSettings,
  createEmptyContact,
  createId,
  nowUtcTimestamp,
  parseResumeDocument,
  RESUME_SCHEMA_VERSION,
  STANDARD_SECTION_KEYS,
  toCustomSectionKey,
  type AchievementsSection,
  type CertificationsSection,
  type Contact,
  type CustomSectionsList,
  type EducationSection,
  type EntityId,
  type ExperienceSection,
  type LanguagesSection,
  type LayoutSettings,
  type ProjectsSection,
  type PublicationsSection,
  type ResumeDocument,
  type ResumePhoto,
  type ResumeValidationIssue,
  type SectionKey,
  type SkillsSection,
  type SourceOverride,
  type VersionSnapshot,
  type VolunteerSection,
} from '../core';
import {
  DB_SCHEMA_VERSION,
  getDefaultDatabase,
  type DraftRecord,
  type ResumeForgeDatabase,
  type StoredArtifactRecord,
} from './db';
import { openAndMigrateDatabase } from './migrations';

export type StorageError =
  | { readonly kind: 'not_found'; readonly message: string }
  | { readonly kind: 'conflict'; readonly message: string; readonly currentRevision?: number }
  | { readonly kind: 'quota'; readonly message: string }
  | { readonly kind: 'storage'; readonly message: string }
  | {
      readonly kind: 'invalid';
      readonly message: string;
      readonly issues?: ReadonlyArray<ResumeValidationIssue>;
    };

export type StorageResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: StorageError };

export interface CreateResumeInput {
  readonly title?: string;
  readonly contact?: Contact;
  readonly summary?: string;
  readonly experience?: ExperienceSection;
  readonly education?: EducationSection;
  readonly skills?: SkillsSection;
  readonly projects?: ProjectsSection;
  readonly certifications?: CertificationsSection;
  readonly volunteer?: VolunteerSection;
  readonly achievements?: AchievementsSection;
  readonly languages?: LanguagesSection;
  readonly publications?: PublicationsSection;
  readonly customSections?: CustomSectionsList;
  readonly sectionOrder?: SectionKey[];
  readonly hiddenSections?: SectionKey[];
  readonly layout?: Partial<LayoutSettings>;
  /** Optional headshot (ADR-0011). On update, pass `undefined` explicitly to remove it. */
  readonly photo?: ResumePhoto | undefined;
  readonly variantOf?: EntityId | undefined;
  readonly variantLabel?: string | undefined;
}

export interface UpdateResumePatch extends Omit<CreateResumeInput, 'summary'> {
  readonly summary?: string | undefined;
}

export interface DuplicateResumeOptions {
  readonly title?: string;
  readonly asVariant?: boolean;
  readonly variantLabel?: string;
}

export interface DeleteResumeResult {
  readonly id: string;
  readonly deletedVersions: number;
  readonly deletedArtifacts: number;
  readonly deletedSourceOverrides: number;
  readonly deletedDrafts: number;
}

export interface DeletedResumeBundle {
  readonly resume: ResumeDocument;
  readonly versions: ReadonlyArray<VersionSnapshot>;
  readonly artifacts: ReadonlyArray<StoredArtifactRecord>;
  readonly sourceOverride: SourceOverride | null;
  readonly draft: DraftRecord | null;
}

export function pickUniqueDefaultTitle(
  existingTitles: ReadonlyArray<string>,
  base = 'Untitled Resume',
): string {
  const normalized = new Set(existingTitles.map((title) => title.trim().toLocaleLowerCase()));
  if (!normalized.has(base.toLocaleLowerCase())) {
    return base;
  }
  let counter = 2;
  while (normalized.has(`${base} ${counter}`.toLocaleLowerCase())) {
    counter += 1;
  }
  return `${base} ${counter}`;
}

export interface ResumeRepository {
  create(input?: CreateResumeInput): Promise<StorageResult<ResumeDocument>>;
  get(id: string): Promise<StorageResult<ResumeDocument>>;
  list(): Promise<StorageResult<ResumeDocument[]>>;
  update(
    id: string,
    expectedRevision: number,
    patch: UpdateResumePatch,
  ): Promise<StorageResult<ResumeDocument>>;
  duplicate(id: string, options?: DuplicateResumeOptions): Promise<StorageResult<ResumeDocument>>;
  delete(id: string): Promise<StorageResult<DeleteResumeResult>>;
}

const COPY_PREFIX = 'Copy of ';
const MAX_TITLE_LENGTH = 200;

function formatValidationErrorMessage(
  issues: ReadonlyArray<ResumeValidationIssue> | undefined,
  fallback: string,
): string {
  const first = issues?.[0];
  if (!first) {
    return fallback;
  }
  const path = first.path.trim();
  if (path === 'title') {
    return first.message.toLowerCase().includes('title')
      ? first.message
      : `Resume title is invalid: ${first.message}`;
  }
  if (first.message.trim().length > 0) {
    return first.message;
  }
  return fallback;
}

function formatCopyCandidate(prefix: string, base: string): string {
  const candidate = `${prefix}${base}`;
  if (candidate.length <= MAX_TITLE_LENGTH) {
    return candidate;
  }
  return `${prefix}${base.slice(0, Math.max(1, MAX_TITLE_LENGTH - prefix.length))}`;
}

/**
 * Generates a clearly distinguishable duplicate title (`Copy of Alpha CV`,
 * `Copy 2 of Alpha CV`, `Copy 3 of Alpha CV`, ...) that never collides with
 * existing saved resume titles (RF-237).
 */
export function createDuplicateTitle(
  sourceTitle: string,
  existingTitles: readonly string[] = [],
): string {
  const base = sourceTitle.trim().length > 0 ? sourceTitle.trim() : 'Untitled Resume';
  const taken = new Set(existingTitles.map((t) => t.trim().toLowerCase()));

  const first = formatCopyCandidate(COPY_PREFIX, base);
  if (!taken.has(first.toLowerCase())) {
    return first;
  }

  for (let n = 2; n < 10_000; n += 1) {
    const numbered = formatCopyCandidate(`Copy ${n} of `, base);
    if (!taken.has(numbered.toLowerCase())) {
      return numbered;
    }
  }

  return first;
}

function cloneResumeWithFreshIds(
  source: ResumeDocument,
  title: string,
  now: string,
): ResumeDocument {
  const cloned = structuredClone(source);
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

  return {
    ...cloned,
    schemaVersion: RESUME_SCHEMA_VERSION,
    id: createId(),
    title,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    contact: {
      ...cloned.contact,
      links: cloned.contact.links.map((link) => ({ ...link, id: createId() })),
    },
    experience: cloned.experience.map((item) => ({
      ...item,
      id: createId(),
      bullets: item.bullets.map((bullet) => ({ ...bullet, id: createId() })),
    })),
    education: cloned.education.map((item) => ({
      ...item,
      id: createId(),
    })),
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
    certifications: cloned.certifications.map((cert) => ({
      ...cert,
      id: createId(),
    })),
    achievements: cloned.achievements.map((item) => ({ ...item, id: createId() })),
    languages: cloned.languages.map((item) => ({ ...item, id: createId() })),
    publications: cloned.publications.map((item) => ({ ...item, id: createId() })),
    customSections,
    sectionOrder: cloned.sectionOrder.map(remapSectionKey),
    hiddenSections: cloned.hiddenSections.map(remapSectionKey),
    layout: { ...cloned.layout },
    ...(cloned.photo ? { photo: { ...cloned.photo } } : {}),
  };
}

function compareStringsAsc(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function compareResumesByUpdatedDesc(a: ResumeDocument, b: ResumeDocument): number {
  const updatedOrder = compareStringsAsc(b.updatedAt, a.updatedAt);
  if (updatedOrder !== 0) {
    return updatedOrder;
  }
  const createdOrder = compareStringsAsc(b.createdAt, a.createdAt);
  if (createdOrder !== 0) {
    return createdOrder;
  }
  return compareStringsAsc(a.id, b.id);
}

async function openReadyDatabase(
  target: ResumeForgeDatabase,
): Promise<StorageResult<ResumeForgeDatabase>> {
  const openResult = await openAndMigrateDatabase(target, DB_SCHEMA_VERSION);
  if (!openResult.ok) {
    return {
      ok: false,
      error: {
        kind: 'storage',
        message: openResult.message,
      },
    };
  }
  return { ok: true, value: target };
}

function getErrorName(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return '';
  }
  const candidate = error as { name?: unknown; inner?: { name?: unknown } };
  if (typeof candidate.name === 'string' && candidate.name.length > 0) {
    return candidate.name;
  }
  if (typeof candidate.inner?.name === 'string') {
    return candidate.inner.name;
  }
  return '';
}

export function mapStorageError(error: unknown): StorageError {
  const name = getErrorName(error);
  if (name === 'QuotaExceededError') {
    return {
      kind: 'quota',
      message: 'Browser storage quota exceeded. Export a backup or free local space.',
    };
  }
  if (name === 'ConstraintError') {
    return {
      kind: 'conflict',
      message: 'A record with this identifier already exists.',
    };
  }
  return {
    kind: 'storage',
    message:
      'Could not save to this browser. Check that you are not in a private window and that site data is allowed.',
  };
}

export function createResumeRepository(db?: ResumeForgeDatabase): ResumeRepository {
  const resolveDb = () => db ?? getDefaultDatabase();

  return {
    async create(input: CreateResumeInput = {}): Promise<StorageResult<ResumeDocument>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      const now = nowUtcTimestamp();
      const customSections = input.customSections ?? [];
      const defaultSectionOrder: SectionKey[] = [
        ...STANDARD_SECTION_KEYS,
        ...customSections.map((section) => toCustomSectionKey(section.id)),
      ];

      const resolvedTitle =
        input.title !== undefined
          ? input.title
          : pickUniqueDefaultTitle(
              (await target.resumes.toArray()).map((existing) => existing.title),
            );

      const candidate = {
        schemaVersion: RESUME_SCHEMA_VERSION,
        id: createId(),
        title: resolvedTitle,
        revision: 1,
        createdAt: now,
        updatedAt: now,
        contact: input.contact ?? createEmptyContact(),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        experience: input.experience ?? [],
        education: input.education ?? [],
        skills: input.skills ?? [],
        projects: input.projects ?? [],
        certifications: input.certifications ?? [],
        volunteer: input.volunteer ?? [],
        achievements: input.achievements ?? [],
        languages: input.languages ?? [],
        publications: input.publications ?? [],
        customSections,
        sectionOrder: input.sectionOrder ?? defaultSectionOrder,
        hiddenSections: input.hiddenSections ?? [],
        layout: {
          ...createDefaultLayoutSettings(),
          ...(input.layout ?? {}),
        },
        ...(input.photo !== undefined ? { photo: input.photo } : {}),
        ...(input.variantOf !== undefined ? { variantOf: input.variantOf } : {}),
        ...(input.variantLabel !== undefined ? { variantLabel: input.variantLabel } : {}),
      };

      const parsed = parseResumeDocument(candidate);
      if (!parsed.ok) {
        const issues = parsed.kind === 'invalid' ? parsed.issues : undefined;
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: formatValidationErrorMessage(
              issues,
              'Some resume fields need attention before saving.',
            ),
            ...(issues ? { issues } : {}),
          },
        };
      }

      try {
        await target.resumes.add(parsed.value);
        return {
          ok: true,
          value: structuredClone(parsed.value),
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async get(id: string): Promise<StorageResult<ResumeDocument>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        const record = await dbResult.value.resumes.get(id);
        if (!record) {
          return {
            ok: false,
            error: {
              kind: 'not_found',
              message: 'Resume record was not found.',
            },
          };
        }

        const parsed = parseResumeDocument(record);
        if (!parsed.ok) {
          return {
            ok: false,
            error: {
              kind: 'invalid',
              message: 'Stored resume record failed validation.',
              ...(parsed.kind === 'invalid' ? { issues: parsed.issues } : {}),
            },
          };
        }

        return {
          ok: true,
          value: structuredClone(parsed.value),
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async list(): Promise<StorageResult<ResumeDocument[]>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }

      try {
        const rawRecords = await dbResult.value.resumes.orderBy('updatedAt').reverse().toArray();
        const validated: ResumeDocument[] = [];

        for (const record of rawRecords) {
          const parsed = parseResumeDocument(record);
          if (!parsed.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'One or more stored resume records failed validation.',
                ...(parsed.kind === 'invalid' ? { issues: parsed.issues } : {}),
              },
            };
          }
          validated.push(structuredClone(parsed.value));
        }

        validated.sort(compareResumesByUpdatedDesc);
        return {
          ok: true,
          value: validated,
        };
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async update(
      id: string,
      expectedRevision: number,
      patch: UpdateResumePatch,
    ): Promise<StorageResult<ResumeDocument>> {
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        return {
          ok: false,
          error: {
            kind: 'invalid',
            message: 'Expected revision must be a positive integer.',
          },
        };
      }

      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        return await target.transaction('rw', target.resumes, async () => {
          const existing = await target.resumes.get(id);
          if (!existing) {
            return {
              ok: false,
              error: {
                kind: 'not_found',
                message: 'Resume record was not found.',
              },
            };
          }

          const existingParsed = parseResumeDocument(existing);
          if (!existingParsed.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Stored resume record failed validation.',
                ...(existingParsed.kind === 'invalid' ? { issues: existingParsed.issues } : {}),
              },
            };
          }

          const current = existingParsed.value;
          if (current.revision !== expectedRevision) {
            return {
              ok: false,
              error: {
                kind: 'conflict',
                message:
                  'Resume was modified in another session or tab. Reload to review the latest revision.',
                currentRevision: current.revision,
              },
            };
          }

          const now = nowUtcTimestamp();
          const nextUpdatedAt = now >= current.updatedAt ? now : current.updatedAt;
          const nextSummary = 'summary' in patch ? patch.summary : current.summary;
          const nextPhoto = 'photo' in patch ? patch.photo : current.photo;
          const nextVariantOf = 'variantOf' in patch ? patch.variantOf : current.variantOf;
          const nextVariantLabel =
            'variantLabel' in patch ? patch.variantLabel : current.variantLabel;

          const candidate = {
            schemaVersion: RESUME_SCHEMA_VERSION,
            id: current.id,
            title: patch.title ?? current.title,
            revision: current.revision + 1,
            createdAt: current.createdAt,
            updatedAt: nextUpdatedAt,
            contact: patch.contact ?? current.contact,
            ...(nextSummary !== undefined ? { summary: nextSummary } : {}),
            experience: patch.experience ?? current.experience,
            education: patch.education ?? current.education,
            skills: patch.skills ?? current.skills,
            projects: patch.projects ?? current.projects,
            certifications: patch.certifications ?? current.certifications,
            volunteer: patch.volunteer ?? current.volunteer,
            achievements: patch.achievements ?? current.achievements,
            languages: patch.languages ?? current.languages,
            publications: patch.publications ?? current.publications,
            customSections: patch.customSections ?? current.customSections,
            sectionOrder: patch.sectionOrder ?? current.sectionOrder,
            hiddenSections: patch.hiddenSections ?? current.hiddenSections,
            layout: {
              ...current.layout,
              ...(patch.layout ?? {}),
            },
            ...(nextPhoto !== undefined ? { photo: nextPhoto } : {}),
            ...(nextVariantOf !== undefined ? { variantOf: nextVariantOf } : {}),
            ...(nextVariantLabel !== undefined ? { variantLabel: nextVariantLabel } : {}),
          };

          const parsed = parseResumeDocument(candidate);
          if (!parsed.ok) {
            const issues = parsed.kind === 'invalid' ? parsed.issues : undefined;
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: formatValidationErrorMessage(
                  issues,
                  'Some resume fields need attention before saving.',
                ),
                ...(issues ? { issues } : {}),
              },
            };
          }

          await target.resumes.put(parsed.value);
          return {
            ok: true,
            value: structuredClone(parsed.value),
          };
        });
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async duplicate(
      id: string,
      options?: DuplicateResumeOptions,
    ): Promise<StorageResult<ResumeDocument>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        return await target.transaction('rw', target.resumes, async () => {
          const existing = await target.resumes.get(id);
          if (!existing) {
            return {
              ok: false,
              error: {
                kind: 'not_found',
                message: 'Resume record was not found.',
              },
            };
          }

          const existingParsed = parseResumeDocument(existing);
          if (!existingParsed.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Stored resume record failed validation.',
                ...(existingParsed.kind === 'invalid' ? { issues: existingParsed.issues } : {}),
              },
            };
          }

          const allExistingTitles = options?.title
            ? []
            : (await target.resumes.toArray()).map((record) => record.title);
          const variantLabel = options?.asVariant
            ? options.variantLabel?.trim() || 'Tailored variant'
            : undefined;
          const title =
            options?.title ??
            (options?.asVariant
              ? createDuplicateTitle(
                  `${existingParsed.value.title} (${variantLabel})`,
                  allExistingTitles,
                ).replace(/ \(Copy\)$/, '')
              : createDuplicateTitle(existingParsed.value.title, allExistingTitles));
          const cloned = cloneResumeWithFreshIds(existingParsed.value, title, nowUtcTimestamp());
          const candidate = options?.asVariant
            ? {
                ...cloned,
                variantOf: existingParsed.value.variantOf ?? existingParsed.value.id,
                variantLabel,
              }
            : cloned;

          const parsed = parseResumeDocument(candidate);
          if (!parsed.ok) {
            return {
              ok: false,
              error: {
                kind: 'invalid',
                message: 'Duplicated resume document failed validation before storage.',
                ...(parsed.kind === 'invalid' ? { issues: parsed.issues } : {}),
              },
            };
          }

          await target.resumes.add(parsed.value);
          return {
            ok: true,
            value: structuredClone(parsed.value),
          };
        });
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },

    async delete(id: string): Promise<StorageResult<DeleteResumeResult>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        return await target.transaction(
          'rw',
          [
            target.resumes,
            target.sourceOverrides,
            target.versions,
            target.artifacts,
            target.drafts,
          ],
          async () => {
            const existing = await target.resumes.get(id);
            if (!existing) {
              return {
                ok: false,
                error: {
                  kind: 'not_found',
                  message: 'Resume record was not found.',
                },
              };
            }

            const deletedVersions = await target.versions.where('resumeId').equals(id).delete();
            const deletedArtifacts = await target.artifacts.where('resumeId').equals(id).delete();

            const hasOverride = (await target.sourceOverrides.get(id)) !== undefined;
            if (hasOverride) {
              await target.sourceOverrides.delete(id);
            }

            const hasDraft = (await target.drafts.get(id)) !== undefined;
            if (hasDraft) {
              await target.drafts.delete(id);
            }

            await target.resumes.delete(id);

            // RF-279: deleting a parent resume turns its variants into normal standalone resumes
            await target.resumes.toCollection().modify((record: Record<string, unknown>) => {
              if (record.variantOf === id) {
                delete record.variantOf;
              }
            });

            return {
              ok: true,
              value: {
                id,
                deletedVersions,
                deletedArtifacts,
                deletedSourceOverrides: hasOverride ? 1 : 0,
                deletedDrafts: hasDraft ? 1 : 0,
              },
            };
          },
        );
      } catch (error) {
        return {
          ok: false,
          error: mapStorageError(error),
        };
      }
    },
  };
}

export async function captureResumeBundle(
  id: string,
  db?: ResumeForgeDatabase,
): Promise<StorageResult<DeletedResumeBundle>> {
  const dbResult = await openReadyDatabase(db ?? getDefaultDatabase());
  if (!dbResult.ok) {
    return dbResult;
  }
  const target = dbResult.value;
  try {
    return await target.transaction(
      'r',
      [target.resumes, target.sourceOverrides, target.versions, target.artifacts, target.drafts],
      async () => {
        const resume = await target.resumes.get(id);
        if (!resume) {
          return {
            ok: false,
            error: {
              kind: 'not_found',
              message: 'Resume record was not found.',
            },
          };
        }
        const versions = await target.versions.where('resumeId').equals(id).toArray();
        const artifacts = await target.artifacts.where('resumeId').equals(id).toArray();
        const sourceOverride = (await target.sourceOverrides.get(id)) ?? null;
        const draft = (await target.drafts.get(id)) ?? null;
        return {
          ok: true,
          value: {
            resume: structuredClone(resume),
            versions: structuredClone(versions),
            artifacts: structuredClone(artifacts),
            sourceOverride: sourceOverride ? structuredClone(sourceOverride) : null,
            draft: draft ? structuredClone(draft) : null,
          },
        };
      },
    );
  } catch (error) {
    return {
      ok: false,
      error: mapStorageError(error),
    };
  }
}

export async function restoreResumeBundle(
  bundle: DeletedResumeBundle,
  db?: ResumeForgeDatabase,
): Promise<StorageResult<ResumeDocument>> {
  const dbResult = await openReadyDatabase(db ?? getDefaultDatabase());
  if (!dbResult.ok) {
    return dbResult;
  }
  const target = dbResult.value;
  try {
    return await target.transaction(
      'rw',
      [target.resumes, target.sourceOverrides, target.versions, target.artifacts, target.drafts],
      async () => {
        await target.resumes.put(structuredClone(bundle.resume));
        if (bundle.versions.length > 0) {
          await target.versions.bulkPut(structuredClone([...bundle.versions]));
        }
        if (bundle.artifacts.length > 0) {
          await target.artifacts.bulkPut(structuredClone([...bundle.artifacts]));
        }
        if (bundle.sourceOverride) {
          await target.sourceOverrides.put(structuredClone(bundle.sourceOverride));
        }
        if (bundle.draft) {
          await target.drafts.put(structuredClone(bundle.draft));
        }
        return {
          ok: true,
          value: structuredClone(bundle.resume),
        };
      },
    );
  } catch (error) {
    return {
      ok: false,
      error: mapStorageError(error),
    };
  }
}

export const resumeRepository: ResumeRepository = createResumeRepository();
