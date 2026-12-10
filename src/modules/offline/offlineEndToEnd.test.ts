import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import { buildFullBackupExport, executeTransactionalRestore, parseBackupJson } from '../backup';
import { computeSha256Hex } from '../compiler';
import { createId } from '../core';
import { buildTexDownloadArtifact, prepareCurrentPdfDownload } from '../export';
import { createDatabase, type ResumeForgeDatabase } from '../storage/db';
import { createGenerationRepository } from '../storage/generationRepository';
import { createResumeRepository } from '../storage/resumeRepository';
import { renderClassicTemplate } from '../templates';
import { aggregateValidationReport, extractPdfTextByPage } from '../validation';
import {
  precacheVerifiedCompilerAssets,
  verifyCompilerPrecacheReady,
  type CacheLike,
  type CacheStorageLike,
} from './compilerPrecache';

const openDbs: ResumeForgeDatabase[] = [];

function createMemoryCaches(): CacheStorageLike {
  const buckets = new Map<string, Map<string, Uint8Array>>();
  return {
    async open(name: string): Promise<CacheLike> {
      let bucket = buckets.get(name);
      if (!bucket) {
        bucket = new Map<string, Uint8Array>();
        buckets.set(name, bucket);
      }
      return {
        async put(url: string, res: Response) {
          bucket!.set(url, new Uint8Array(await res.arrayBuffer()));
        },
        async match(url: string) {
          const data = bucket!.get(url);
          if (!data) return undefined;
          return {
            async arrayBuffer() {
              const copy = new Uint8Array(data.byteLength);
              copy.set(data);
              return copy.buffer;
            },
          };
        },
      };
    },
    async keys() {
      return Array.from(buckets.keys());
    },
    async delete(name: string) {
      return buckets.delete(name);
    },
  };
}

afterEach(async () => {
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

describe('Offline end-to-end lifecycle (RF-144)', () => {
  it('completes precache -> offline edit -> compile -> validate -> export -> reopen/restore with zero backend', async () => {
    // 1. Precache approved compiler assets while online
    const wasmBytes = new TextEncoder().encode('OFFLINE_WASM_BINARY');
    const wasmHash = await computeSha256Hex(wasmBytes);
    const manifest = {
      schemaVersion: 1 as const,
      engine: 'busytex' as const,
      version: '2026.12.1',
      baseUrl: '/compiler',
      assets: [{ path: 'busytex.wasm', sha256: wasmHash, bytes: wasmBytes.byteLength }],
    };

    const caches = createMemoryCaches();
    const cached = await precacheVerifiedCompilerAssets(manifest, {
      caches,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        arrayBuffer: async () => wasmBytes.slice().buffer,
      }),
    });
    expect(cached.ok && cached.offlineReady).toBe(true);
    expect(await verifyCompilerPrecacheReady(manifest, caches)).toBe(true);

    // 2. Offline edit & deterministic LaTeX generation (no network)
    const idb = new IDBFactory();
    const dbName = `resumeforge-offline-e2e-${createId()}`;
    const db = createDatabase({ name: dbName, indexedDB: idb, IDBKeyRange });
    openDbs.push(db);

    const resumes = createResumeRepository(db);
    const generations = createGenerationRepository(db);

    const created = await resumes.create({ title: 'Offline Staff Engineer' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await resumes.update(created.value.id, created.value.revision, {
      contact: {
        ...created.value.contact,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
      experience: [
        {
          id: createId(),
          role: 'Staff Engineer',
          company: 'Offline Systems',
          start: { year: 2022 },
          current: true,
          bullets: [{ id: createId(), text: 'Shipped local-first offline LaTeX workflow.' }],
        },
      ],
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    const rendered = renderClassicTemplate(updated.value);
    const sourceHash = await computeSha256Hex(new TextEncoder().encode(rendered.source));

    // 3. Offline PDF artifact + Phase 7 ATS technical validation
    const pdfBytes = createMinimalSamplePdfBytes(
      [
        'Ada Lovelace',
        'ada@example.com',
        'Experience',
        'Staff Engineer - Offline Systems',
        'Shipped local-first offline LaTeX workflow.',
      ].join('\n'),
    );
    const pdfHash = await computeSha256Hex(pdfBytes);

    const extraction = await extractPdfTextByPage(pdfBytes);
    expect(extraction.ok).toBe(true);

    const report = aggregateValidationReport({
      resume: updated.value,
      pdfHash,
      sourceMode: 'generated',
      extractionResult: extraction,
    });
    expect(report.report.overallStatus).toBe('pass');

    // 4. Offline persist + .tex, .pdf, and full backup export
    const persisted = await generations.persistSuccessfulGeneration({
      resumeId: updated.value.id,
      resumeTitle: updated.value.title,
      compileJobId: createId(),
      sourceMode: 'generated',
      source: rendered.source,
      pdfBytes,
      pageCount: 1,
      compilerEngineVersion: 'busytex-0.1.0',
      templateId: 'classic',
      templateVersion: '1.0.0',
    });
    expect(persisted.ok).toBe(true);

    const texDownload = buildTexDownloadArtifact(rendered.source, updated.value.title);
    expect(new TextDecoder().decode(texDownload.bytes)).toBe(rendered.source);

    const pdfDownload = prepareCurrentPdfDownload({
      resumeTitle: updated.value.title,
      expectedTarget: {
        resumeId: updated.value.id,
        revision: updated.value.revision,
        templateId: 'classic',
        templateVersion: '1.0.0',
        sourceHash,
      },
      lastSuccessfulArtifact: {
        jobId: createId(),
        resumeId: updated.value.id,
        revision: updated.value.revision,
        templateId: 'classic',
        templateVersion: '1.0.0',
        sourceHash,
        pdf: pdfBytes,
        log: '',
        compiledAt: '2026-12-10T00:00:00.000Z',
      },
      compileStatus: 'succeeded',
    });
    expect(pdfDownload.ok).toBe(true);

    const backup = await buildFullBackupExport({ resumes: [updated.value] });
    expect(backup.ok).toBe(true);
    if (!backup.ok) return;

    // 5. Reopen fresh IndexedDB instance & transactional restore offline
    db.close();
    const reopenedDb = createDatabase({ name: dbName, indexedDB: idb, IDBKeyRange });
    openDbs.push(reopenedDb);
    const reopenedResumes = createResumeRepository(reopenedDb);
    const reloaded = await reopenedResumes.get(updated.value.id);
    expect(reloaded.ok && reloaded.value.contact.fullName).toBe('Ada Lovelace');

    const parsedBackup = await parseBackupJson(backup.artifact.bytes);
    expect(parsedBackup.ok).toBe(true);
    if (!parsedBackup.ok) return;

    const restored = await executeTransactionalRestore({
      envelope: parsedBackup.envelope,
      decodedArtifacts: parsedBackup.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: true,
      db: reopenedDb,
    });
    expect(restored.ok).toBe(true);
  });
});
