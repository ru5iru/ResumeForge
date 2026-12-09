import { computeSha256Hex, hasValidPdfHeader } from '../compiler';
import {
  createId,
  generatedArtifactSchema,
  nowUtcTimestamp,
  parseResumeDocument,
  versionSnapshotSchema,
  type SourceMode,
  type TemplateId,
  type VersionSnapshot,
} from '../core';
import {
  buildTexDownloadArtifact,
  sanitizeDownloadBaseName,
  type DownloadableFileArtifact,
} from '../export';
import {
  DB_SCHEMA_VERSION,
  getDefaultDatabase,
  type ResumeForgeDatabase,
  type StoredArtifactRecord,
} from './db';
import { openAndMigrateDatabase } from './migrations';
import { mapStorageError, type StorageError, type StorageResult } from './resumeRepository';

export interface PersistGenerationInput {
  readonly resumeId: string;
  readonly resumeTitle?: string;
  readonly compileJobId: string;
  readonly sourceMode: SourceMode;
  readonly source: string;
  readonly pdfBytes: Uint8Array;
  readonly pageCount: number;
  readonly compilerEngineVersion: string;
  readonly templateId: TemplateId;
  readonly templateVersion: string;
  readonly label?: string;
}

export interface GenerationFallbackDownloads {
  readonly pdf: DownloadableFileArtifact;
  readonly tex: DownloadableFileArtifact;
}

export interface PersistedGenerationBundle {
  readonly artifact: StoredArtifactRecord;
  readonly snapshot: VersionSnapshot;
}

export type PersistGenerationOutcome =
  | {
      readonly ok: true;
      readonly persisted: true;
      readonly bundle: PersistedGenerationBundle;
      readonly fallbackDownloads: GenerationFallbackDownloads;
    }
  | {
      readonly ok: false;
      readonly persisted: false;
      readonly error: StorageError;
      readonly fallbackDownloads: GenerationFallbackDownloads | null;
    };

export interface GenerationRepository {
  persistSuccessfulGeneration(input: PersistGenerationInput): Promise<PersistGenerationOutcome>;
  getArtifact(artifactId: string): Promise<StorageResult<StoredArtifactRecord>>;
  listArtifacts(resumeId: string): Promise<StorageResult<StoredArtifactRecord[]>>;
}

function buildFallbackDownloads(
  source: string,
  pdfBytes: Uint8Array,
  title: string,
): GenerationFallbackDownloads {
  const bytesCopy = pdfBytes.slice();
  const stem = sanitizeDownloadBaseName(title);
  return {
    tex: buildTexDownloadArtifact(source, title),
    pdf: {
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      bytes: bytesCopy,
      byteLength: bytesCopy.byteLength,
    },
  };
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

/**
 * Atomically persists a successful PDF generation (compiled artifact + linked
 * version snapshot with source, PDF bytes, SHA-256 hashes, and engine/template
 * metadata). If IndexedDB persistence fails (e.g. quota exhaustion or abort),
 * both writes roll back and `fallbackDownloads` still provides exact `.pdf` and
 * `.tex` files for explicit user download.
 */
export function createGenerationRepository(db?: ResumeForgeDatabase): GenerationRepository {
  const resolveDb = () => db ?? getDefaultDatabase();

  return {
    async persistSuccessfulGeneration(
      input: PersistGenerationInput,
    ): Promise<PersistGenerationOutcome> {
      if (input.pdfBytes.byteLength === 0 || !hasValidPdfHeader(input.pdfBytes)) {
        return {
          ok: false,
          persisted: false,
          error: {
            kind: 'invalid',
            message: 'Cannot persist generation: PDF bytes are empty or missing %PDF- header.',
          },
          fallbackDownloads: null,
        };
      }

      const fallbackTitle = input.resumeTitle ?? 'resume';
      const fallbackDownloads = buildFallbackDownloads(input.source, input.pdfBytes, fallbackTitle);

      const sourceHash = await computeSha256Hex(new TextEncoder().encode(input.source));
      const pdfHash = await computeSha256Hex(input.pdfBytes);
      const createdAt = nowUtcTimestamp();
      const artifactId = createId();
      const snapshotId = createId();

      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return {
          ok: false,
          persisted: false,
          error: dbResult.error,
          fallbackDownloads,
        };
      }
      const target = dbResult.value;

      try {
        return await target.transaction(
          'rw',
          [target.resumes, target.artifacts, target.versions],
          async () => {
            const existing = await target.resumes.get(input.resumeId);
            if (!existing) {
              return {
                ok: false as const,
                persisted: false as const,
                error: {
                  kind: 'not_found' as const,
                  message: 'Resume record was not found.',
                },
                fallbackDownloads,
              };
            }

            const parsedResume = parseResumeDocument(existing);
            if (!parsedResume.ok) {
              return {
                ok: false as const,
                persisted: false as const,
                error: {
                  kind: 'invalid' as const,
                  message: 'Stored resume document failed validation.',
                  ...(parsedResume.kind === 'invalid' ? { issues: parsedResume.issues } : {}),
                },
                fallbackDownloads,
              };
            }

            const artifactCandidate = {
              id: artifactId,
              resumeId: parsedResume.value.id,
              compileJobId: input.compileJobId,
              sourceMode: input.sourceMode,
              sourceRevision: parsedResume.value.revision,
              source: input.source,
              sourceHash,
              pdfHash,
              pdfByteLength: input.pdfBytes.byteLength,
              pageCount: input.pageCount,
              compilerEngineVersion: input.compilerEngineVersion,
              templateId: input.templateId,
              templateVersion: input.templateVersion,
              createdAt,
            };

            const parsedArtifact = generatedArtifactSchema.safeParse(artifactCandidate);
            if (!parsedArtifact.success) {
              return {
                ok: false as const,
                persisted: false as const,
                error: {
                  kind: 'invalid' as const,
                  message: 'Generated artifact metadata failed schema validation.',
                  issues: parsedArtifact.error.issues.map((issue) => ({
                    path: issue.path.join('.'),
                    message: issue.message,
                  })),
                },
                fallbackDownloads,
              };
            }

            const snapshotCandidate = {
              id: snapshotId,
              resumeId: parsedResume.value.id,
              revision: parsedResume.value.revision,
              sourceMode: input.sourceMode,
              artifactId: parsedArtifact.data.id,
              ...(input.label !== undefined ? { label: input.label } : {}),
              createdAt,
              document: structuredClone(parsedResume.value),
            };

            const parsedSnapshot = versionSnapshotSchema.safeParse(snapshotCandidate);
            if (!parsedSnapshot.success) {
              return {
                ok: false as const,
                persisted: false as const,
                error: {
                  kind: 'invalid' as const,
                  message: 'Version snapshot failed schema validation.',
                  issues: parsedSnapshot.error.issues.map((issue) => ({
                    path: issue.path.join('.'),
                    message: issue.message,
                  })),
                },
                fallbackDownloads,
              };
            }

            const storedArtifact: StoredArtifactRecord = {
              ...parsedArtifact.data,
              pdfBytes: input.pdfBytes.slice(),
            };

            // Atomic commit: both records succeed or both roll back together.
            await target.artifacts.add(storedArtifact);
            await target.versions.add(parsedSnapshot.data);

            const titledDownloads = buildFallbackDownloads(
              input.source,
              input.pdfBytes,
              parsedResume.value.title,
            );

            return {
              ok: true as const,
              persisted: true as const,
              bundle: {
                artifact: storedArtifact,
                snapshot: parsedSnapshot.data,
              },
              fallbackDownloads: titledDownloads,
            };
          },
        );
      } catch (err) {
        return {
          ok: false,
          persisted: false,
          error: mapStorageError(err),
          fallbackDownloads,
        };
      }
    },

    async getArtifact(artifactId: string): Promise<StorageResult<StoredArtifactRecord>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        const record = await target.artifacts.get(artifactId);
        if (!record) {
          return {
            ok: false,
            error: {
              kind: 'not_found',
              message: 'Compiled artifact record was not found.',
            },
          };
        }
        return { ok: true, value: record };
      } catch (err) {
        return { ok: false, error: mapStorageError(err) };
      }
    },

    async listArtifacts(resumeId: string): Promise<StorageResult<StoredArtifactRecord[]>> {
      const dbResult = await openReadyDatabase(resolveDb());
      if (!dbResult.ok) {
        return dbResult;
      }
      const target = dbResult.value;

      try {
        const records = await target.artifacts.where('resumeId').equals(resumeId).toArray();
        records.sort((a, b) =>
          b.createdAt === a.createdAt ? 0 : b.createdAt > a.createdAt ? 1 : -1,
        );
        return { ok: true, value: records };
      } catch (err) {
        return { ok: false, error: mapStorageError(err) };
      }
    },
  };
}

export const generationRepository: GenerationRepository = createGenerationRepository();
