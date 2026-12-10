import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview/pdfViewerModel';
import { buildFullBackupExport, executeTransactionalRestore, parseBackupJson } from '../backup';
import { resolveConflictByDuplicate } from './conflictResolution';
import { createDatabase } from './db';
import { createGenerationRepository } from './generationRepository';
import {
  DB_SCHEMA_VERSION,
  openAndMigrateDatabase,
  STORAGE_MIGRATIONS,
  validateMigrationRegistry,
} from './migrations';
import { buildEmergencyResumeExport, isStorageRecoveryError } from './quotaRecovery';
import { createResumeRepository } from './resumeRepository';

function makeFreshDb(name: string, idbFactory = new IDBFactory()) {
  const db = createDatabase({
    name,
    indexedDB: idbFactory,
    IDBKeyRange,
  });
  return { db, idbFactory };
}

describe('Storage resilience scenarios (RF-150)', () => {
  it('1. Eviction recovery: restores full local workspace after complete IndexedDB eviction', async () => {
    const { db } = makeFreshDb('rf-resilience-eviction');
    const repo = createResumeRepository(db);

    const createdA = await repo.create({
      title: 'Ada Lovelace — Principal Engineer',
      contact: { fullName: 'Ada Lovelace', email: 'ada@example.com', links: [] },
      summary: 'Deterministic mathematical engines.',
    });
    const createdB = await repo.create({
      title: 'Grace Hopper — Compiler Architect',
      contact: { fullName: 'Grace Hopper', email: 'grace@example.com', links: [] },
      summary: 'Machine-independent programming languages.',
    });
    expect(createdA.ok).toBe(true);
    expect(createdB.ok).toBe(true);
    if (!createdA.ok || !createdB.ok) return;

    // Export full backup before eviction
    const backup = await buildFullBackupExport({
      resumes: [createdA.value, createdB.value],
    });
    expect(backup.ok).toBe(true);
    if (!backup.ok) return;

    // Simulate browser storage eviction by deleting the entire IndexedDB database
    await db.delete();

    // Open a brand-new database after eviction and verify it is empty
    const { db: freshDb } = makeFreshDb('rf-resilience-eviction-recovered');
    const freshRepo = createResumeRepository(freshDb);
    const beforeRestore = await freshRepo.list();
    expect(beforeRestore.ok).toBe(true);
    if (beforeRestore.ok) {
      expect(beforeRestore.value).toHaveLength(0);
    }

    // Parse and restore backup transactionally
    const parsed = await parseBackupJson(backup.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const restored = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: true,
      db: freshDb,
    });
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.applied.resumesWritten).toBe(2);
    }

    const afterRestore = await freshRepo.list();
    expect(afterRestore.ok).toBe(true);
    if (afterRestore.ok) {
      expect(afterRestore.value.map((r) => r.title).sort()).toEqual([
        'Ada Lovelace — Principal Engineer',
        'Grace Hopper — Compiler Architect',
      ]);
    }
    freshDb.close();
  });

  it('2. Quota exhaustion: surfaces recovery error, builds emergency JSON export, and returns PDF/TEX fallbacks', async () => {
    const { db } = makeFreshDb('rf-resilience-quota');
    const repo = createResumeRepository(db);
    const generations = createGenerationRepository(db);

    const created = await repo.create({
      title: 'Quota Stress Resume',
      contact: { fullName: 'Katherine Johnson', email: 'kj@example.com', links: [] },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Inject QuotaExceededError on resume update
    const quotaError = Object.assign(new Error('QuotaExceededError: disk full'), {
      name: 'QuotaExceededError',
    });
    const putSpy = vi.spyOn(db.resumes, 'put').mockRejectedValueOnce(quotaError);

    const failedUpdate = await repo.update(created.value.id, created.value.revision, {
      summary: 'Unsaved orbital mechanics summary',
    });
    putSpy.mockRestore();

    expect(failedUpdate.ok).toBe(false);
    if (!failedUpdate.ok) {
      expect(failedUpdate.error.kind).toBe('quota');
      expect(isStorageRecoveryError(failedUpdate.error)).toBe(true);
    }

    // Verify emergency JSON export succeeds even when IndexedDB cannot write
    const emergency = buildEmergencyResumeExport({
      ...created.value,
      summary: 'Unsaved orbital mechanics summary',
    });
    expect(emergency.ok).toBe(true);
    if (emergency.ok) {
      expect(emergency.value.filename).toContain('quota-stress-resume');
      expect(emergency.value.json).toContain('Unsaved orbital mechanics summary');
    }

    // Inject QuotaExceededError during generation persistence -> atomic rollback + fallback downloads
    const txSpy = vi.spyOn(db, 'transaction').mockRejectedValueOnce(quotaError);
    const pdfBytes = createMinimalSamplePdfBytes('Katherine Johnson\nOrbital Mechanics');
    const texSource =
      '\\documentclass{article}\n\\begin{document}Katherine Johnson\\end{document}\n';

    const genOutcome = await generations.persistSuccessfulGeneration({
      resumeId: created.value.id,
      resumeTitle: created.value.title,
      compileJobId: 'job-quota-1',
      sourceMode: 'generated',
      source: texSource,
      pdfBytes,
      pageCount: 1,
      compilerEngineVersion: 'busytex-test',
      templateId: 'classic',
      templateVersion: '1.0.0',
    });
    txSpy.mockRestore();

    expect(genOutcome.ok).toBe(false);
    if (!genOutcome.ok) {
      expect(genOutcome.error.kind).toBe('quota');
      expect(genOutcome.fallbackDownloads).not.toBeNull();
      expect(genOutcome.fallbackDownloads?.pdf.byteLength).toBe(pdfBytes.byteLength);
      expect(genOutcome.fallbackDownloads?.tex.filename).toMatch(/\.tex$/);
    }

    // Confirm zero orphaned artifacts were persisted
    const artifacts = await generations.listArtifacts(created.value.id);
    expect(artifacts.ok).toBe(true);
    if (artifacts.ok) {
      expect(artifacts.value).toHaveLength(0);
    }
    db.close();
  });

  it('3. Multi-tab conflict: rejects stale revision overwrite and preserves both edits via conflict copy', async () => {
    const sharedFactory = new IDBFactory();
    const { db: tabADb } = makeFreshDb('rf-resilience-multitab', sharedFactory);
    const { db: tabBDb } = makeFreshDb('rf-resilience-multitab', sharedFactory);
    const tabARepo = createResumeRepository(tabADb);
    const tabBRepo = createResumeRepository(tabBDb);

    const created = await tabARepo.create({
      title: 'Shared Resume',
      contact: { fullName: 'Alan Turing', email: 'alan@example.com', links: [] },
      summary: 'Initial draft',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Both tabs read revision 1
    const loadedByTabB = await tabBRepo.get(created.value.id);
    expect(loadedByTabB.ok).toBe(true);
    if (!loadedByTabB.ok) return;

    // Tab A commits revision 2
    const tabASave = await tabARepo.update(created.value.id, 1, {
      summary: 'Tab A authoritative update',
    });
    expect(tabASave.ok).toBe(true);

    // Tab B attempts to save with stale revision 1 -> must fail with conflict (no silent overwrite)
    const tabBStaleSave = await tabBRepo.update(created.value.id, 1, {
      summary: 'Tab B concurrent update',
    });
    expect(tabBStaleSave.ok).toBe(false);
    if (!tabBStaleSave.ok) {
      expect(tabBStaleSave.error.kind).toBe('conflict');
    }

    // Resolve by duplicating Tab B's unsaved work so neither tab loses data
    const conflictCopy = await resolveConflictByDuplicate(
      {
        ...loadedByTabB.value,
        summary: 'Tab B concurrent update',
      },
      {
        resumes: tabBRepo,
        drafts: { clearDraft: async () => ({ ok: true, value: undefined }) },
      },
    );
    expect(conflictCopy.ok).toBe(true);

    const allResumes = await tabARepo.list();
    expect(allResumes.ok).toBe(true);
    if (allResumes.ok) {
      expect(allResumes.value).toHaveLength(2);
      const summaries = allResumes.value.map((r) => r.summary).sort();
      expect(summaries).toEqual(['Tab A authoritative update', 'Tab B concurrent update']);
    }

    tabADb.close();
    tabBDb.close();
  });

  it('4. Migration safety: validates registry and fails closed on future schema version without data corruption', async () => {
    expect(() => validateMigrationRegistry(STORAGE_MIGRATIONS)).not.toThrow();

    const sharedFactory = new IDBFactory();
    const { db } = makeFreshDb('rf-resilience-migration', sharedFactory);
    const openOk = await openAndMigrateDatabase(db, DB_SCHEMA_VERSION, sharedFactory);
    expect(openOk.ok).toBe(true);

    const repo = createResumeRepository(db);
    const saved = await repo.create({
      title: 'Pre-migration Resume',
      contact: { fullName: 'Margaret Hamilton', email: 'mh@example.com', links: [] },
    });
    expect(saved.ok).toBe(true);
    db.close();

    // Simulate a future release upgrading the same DB to Dexie schema version 2 (native version 20)
    await new Promise<void>((resolve, reject) => {
      const req = sharedFactory.open('rf-resilience-migration', (DB_SCHEMA_VERSION + 1) * 10);
      req.onupgradeneeded = () => {
        // Schema bump to future Dexie v2
      };
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
      req.onerror = () => reject(req.error);
    });

    // Older client (maxSupportedVersion = DB_SCHEMA_VERSION) must fail closed
    const { db: olderClientDb } = makeFreshDb('rf-resilience-migration', sharedFactory);
    const downgradeResult = await openAndMigrateDatabase(
      olderClientDb,
      DB_SCHEMA_VERSION,
      sharedFactory,
    );
    expect(downgradeResult.ok).toBe(false);
    if (!downgradeResult.ok) {
      expect(downgradeResult.kind).toBe('incompatible_future_db');
    }
    olderClientDb.close();
  });
});
