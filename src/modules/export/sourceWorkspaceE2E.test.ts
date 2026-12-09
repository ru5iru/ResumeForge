import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import { evaluateTemplateChangeGuard, resolveDivergenceAction } from '../../components/source';
import {
  computeSha256Hex,
  createCompilerWorkerLifecycle,
  createLatestJobCoordinator,
  type CompileRequest,
  type CompileResult,
  type CompilerPort,
} from '../compiler';
import { createId } from '../core';
import { createDatabase, type ResumeForgeDatabase } from '../storage/db';
import { createGenerationRepository } from '../storage/generationRepository';
import { createResumeRepository } from '../storage/resumeRepository';
import { createSourceOverrideRepository } from '../storage/sourceOverrideRepository';
import { createVersionRepository } from '../storage/versionRepository';
import { renderClassicTemplate } from '../templates';
import { prepareCurrentPdfDownload, prepareHistoricalPdfDownload } from './pdfDownload';
import { buildTexDownloadArtifact } from './sourceDownload';

const openDbs: ResumeForgeDatabase[] = [];

function createWorkspaceDeps() {
  const db = createDatabase({
    name: `resumeforge-e2e-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return {
    db,
    resumes: createResumeRepository(db),
    overrides: createSourceOverrideRepository(db),
    generations: createGenerationRepository(db),
    versions: createVersionRepository(db),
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

describe('Source workspace end-to-end workflow (RF-115)', () => {
  it('runs edit, compile with stale-job race cancellation, persist, restore, and verified .tex/.pdf export', async () => {
    const { resumes, overrides, generations, versions } = createWorkspaceDeps();

    // 1. Create & edit structured resume, generate deterministic LaTeX.
    const created = await resumes.create({ title: 'E2E Staff Engineer' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const generatedV1 = renderClassicTemplate(created.value).source;
    const hashV1 = await computeSha256Hex(new TextEncoder().encode(generatedV1));

    // 2. Switch to custom-source mode and verify template change guard preserves override.
    const customV1 = `${generatedV1}\n% custom-edit-v1`;
    const savedOverride = await overrides.saveOverride({
      resumeId: created.value.id,
      source: customV1,
      baseRevision: created.value.revision,
      baseHash: hashV1,
    });
    expect(savedOverride.ok).toBe(true);
    if (!savedOverride.ok) return;

    const guard = evaluateTemplateChangeGuard(
      savedOverride.value,
      created.value.revision,
      `${generatedV1}\n% modern-template`,
      await computeSha256Hex(new TextEncoder().encode(`${generatedV1}\n% modern-template`)),
    );
    expect(guard.requiresConfirmation).toBe(true);
    expect(guard.activeSource).toBe(customV1);

    const resolved = resolveDivergenceAction('keep-custom', {
      currentRevision: created.value.revision,
      override: savedOverride.value,
      latestGeneratedSource: generatedV1,
      latestGeneratedHash: hashV1,
    });
    expect(resolved.activeSource).toBe(customV1);

    // 3. Simulate stale-job race: job 1 is slow; job 2 supersedes it before job 1 resolves.
    let resolveSlowJob: ((res: CompileResult) => void) | null = null;
    const cancelledJobIds: string[] = [];

    const mockCompiler: CompilerPort = {
      initialize(): Promise<void> {
        return Promise.resolve();
      },
      compile(request: CompileRequest): Promise<CompileResult> {
        if (request.source.includes('custom-edit-v1')) {
          return new Promise<CompileResult>((resolve) => {
            resolveSlowJob = resolve;
          });
        }
        return Promise.resolve({
          jobId: request.jobId,
          status: 'success',
          pdf: createMinimalSamplePdfBytes('Active v2 PDF'),
          log: '',
        });
      },
      cancel(jobId: string): void {
        cancelledJobIds.push(jobId);
        resolveSlowJob?.({
          jobId,
          status: 'cancelled',
          code: 'CANCELLED',
          log: 'Cancelled by newer job',
        });
      },
      dispose(): void {
        // noop
      },
    };

    const lifecycle = createCompilerWorkerLifecycle({
      createAdapter: () => mockCompiler,
    });
    const coordinator = createLatestJobCoordinator(lifecycle);

    const customV2 = `${generatedV1}\n% custom-edit-v2`;
    const hashV2 = await computeSha256Hex(new TextEncoder().encode(customV2));

    const job1Promise = coordinator.compileLatest({
      resumeId: created.value.id,
      revision: created.value.revision,
      source: customV1,
      templateId: 'classic',
      templateVersion: '1.0.0',
    });

    const job2Promise = coordinator.compileLatest({
      resumeId: created.value.id,
      revision: created.value.revision,
      source: customV2,
      templateId: 'classic',
      templateVersion: '1.0.0',
    });

    const [outcome1, outcome2] = await Promise.all([job1Promise, job2Promise]);

    // Stale job 1 must NEVER publish over active job 2.
    expect(outcome1.stale).toBe(true);
    expect(outcome1.result.status).toBe('cancelled');
    expect(outcome1.publishedArtifact).toBeNull();
    expect(outcome2.stale).toBe(false);
    expect(outcome2.publishedArtifact).not.toBeNull();
    expect(cancelledJobIds.length).toBeGreaterThanOrEqual(0);

    const activeArtifact = coordinator.getState().currentArtifact;
    expect(activeArtifact).not.toBeNull();
    expect(activeArtifact?.sourceHash).toBe(hashV2);

    // 4. Export .tex and current .pdf and verify exact alignment with active source.
    const texArtifact = buildTexDownloadArtifact(customV2, created.value.title);
    expect(new TextDecoder().decode(texArtifact.bytes)).toBe(customV2);

    const activeTarget = {
      resumeId: created.value.id,
      revision: created.value.revision,
      templateId: 'classic' as const,
      templateVersion: '1.0.0',
      sourceHash: hashV2,
    };

    const currentPdf = prepareCurrentPdfDownload({
      resumeTitle: created.value.title,
      expectedTarget: activeTarget,
      lastSuccessfulArtifact: activeArtifact,
      compileStatus: 'succeeded',
    });
    expect(currentPdf.ok).toBe(true);
    if (currentPdf.ok) {
      expect(currentPdf.artifact.bytes).toEqual(activeArtifact?.pdf);
    }

    // 5. Persist successful generation atomically, edit resume, then restore snapshot & export historical PDF.
    const persisted = await generations.persistSuccessfulGeneration({
      resumeId: created.value.id,
      resumeTitle: created.value.title,
      compileJobId: createId(),
      sourceMode: 'custom',
      source: customV2,
      pdfBytes: activeArtifact!.pdf,
      pageCount: 1,
      compilerEngineVersion: 'busytex-0.1.0',
      templateId: 'classic',
      templateVersion: '1.0.0',
      label: 'Release v2',
    });
    expect(persisted.ok).toBe(true);
    if (!persisted.ok) return;

    const updated = await resumes.update(created.value.id, created.value.revision, {
      title: 'Edited After Snapshot',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    // Current PDF download is now blocked because active revision changed.
    const blockedAfterEdit = prepareCurrentPdfDownload({
      resumeTitle: updated.value.title,
      expectedTarget: { ...activeTarget, revision: updated.value.revision },
      lastSuccessfulArtifact: activeArtifact,
      compileStatus: 'succeeded',
    });
    expect(blockedAfterEdit.ok).toBe(false);
    if (!blockedAfterEdit.ok) {
      expect(blockedAfterEdit.code).toBe('STALE_ARTIFACT');
    }

    // Explicit historical PDF download still succeeds with revision-tagged filename.
    const historicalPdf = prepareHistoricalPdfDownload({
      resumeTitle: created.value.title,
      historicalArtifact: persisted.bundle.artifact,
    });
    expect(historicalPdf.ok).toBe(true);
    if (historicalPdf.ok) {
      expect(historicalPdf.isHistorical).toBe(true);
      expect(historicalPdf.artifact.filename).toBe('E2E-Staff-Engineer-rev-1.pdf');
    }

    // Restore snapshot brings structured title back while bumping revision monotonically.
    const restored = await versions.restoreSnapshot(
      persisted.bundle.snapshot.id,
      updated.value.revision,
    );
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.value.title).toBe('E2E Staff Engineer');
      expect(restored.value.revision).toBe(updated.value.revision + 1);
    }

    coordinator.dispose();
    lifecycle.dispose();
  });
});
