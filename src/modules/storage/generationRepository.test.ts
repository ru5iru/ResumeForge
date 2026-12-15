import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMinimalSamplePdfBytes } from '../../components/preview';
import { computeSha256Hex } from '../compiler';
import { createId } from '../core';
import { triggerBrowserFileDownload } from '../export';
import { createDatabase, type ResumeForgeDatabase } from './db';
import { createGenerationRepository } from './generationRepository';
import { createResumeRepository } from './resumeRepository';
import { createVersionRepository } from './versionRepository';

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepos() {
  const db = createDatabase({
    name: `resumeforge-generations-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return {
    db,
    resumes: createResumeRepository(db),
    versions: createVersionRepository(db),
    generations: createGenerationRepository(db),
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

describe('generationRepository (RF-114)', () => {
  it('atomically persists source, PDF bytes, SHA-256 hashes, engine/template metadata, and linked version snapshot', async () => {
    const { resumes, versions, generations } = createTestRepos();
    const created = await resumes.create({ title: 'Staff Systems Engineer' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const source = '\\documentclass{article}\n\\begin{document}Snapshot Test\\end{document}';
    const pdfBytes = createMinimalSamplePdfBytes('Snapshot Test');
    const expectedSourceHash = await computeSha256Hex(new TextEncoder().encode(source));
    const expectedPdfHash = await computeSha256Hex(pdfBytes);

    const outcome = await generations.persistSuccessfulGeneration({
      resumeId: created.value.id,
      resumeTitle: created.value.title,
      compileJobId: createId(),
      sourceMode: 'generated',
      source,
      pdfBytes,
      pageCount: 1,
      compilerEngineVersion: 'busytex-0.1.0',
      templateId: 'classic',
      templateVersion: '1.0.0',
      label: 'Initial export',
    });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    expect(outcome.persisted).toBe(true);
    expect(outcome.bundle.artifact.sourceHash).toBe(expectedSourceHash);
    expect(outcome.bundle.artifact.pdfHash).toBe(expectedPdfHash);
    expect(outcome.bundle.artifact.compilerEngineVersion).toBe('busytex-0.1.0');
    expect(outcome.bundle.artifact.templateId).toBe('classic');
    expect(outcome.bundle.artifact.templateVersion).toBe('1.0.0');
    expect(outcome.bundle.artifact.pdfBytes).toEqual(pdfBytes);
    expect(outcome.bundle.snapshot.artifactId).toBe(outcome.bundle.artifact.id);
    expect(outcome.bundle.snapshot.revision).toBe(created.value.revision);

    const listedArtifacts = await generations.listArtifacts(created.value.id);
    expect(listedArtifacts.ok && listedArtifacts.value.length).toBe(1);

    const listedSnapshots = await versions.listSnapshots(created.value.id);
    expect(listedSnapshots.ok && listedSnapshots.value.length).toBe(1);
    if (listedSnapshots.ok) {
      expect(listedSnapshots.value[0]?.artifactId).toBe(outcome.bundle.artifact.id);
    }
  });

  it('rolls back atomically on storage failure and still returns exact fallback .pdf and .tex downloads', async () => {
    const { db, resumes, versions, generations } = createTestRepos();
    const created = await resumes.create({ title: 'Quota Fallback Resume' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Simulate a QuotaExceededError when writing the version snapshot after artifacts.add succeeds.
    const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError');
    vi.spyOn(db.versions, 'add').mockRejectedValueOnce(quotaError);

    const source = '\\documentclass{article}\n\\begin{document}Must Download\\end{document}';
    const pdfBytes = createMinimalSamplePdfBytes('Must Download');

    const outcome = await generations.persistSuccessfulGeneration({
      resumeId: created.value.id,
      resumeTitle: created.value.title,
      compileJobId: createId(),
      sourceMode: 'custom',
      source,
      pdfBytes,
      pageCount: 1,
      compilerEngineVersion: 'busytex-0.1.0',
      templateId: 'modern',
      templateVersion: '1.0.0',
    });

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;

    expect(outcome.persisted).toBe(false);
    expect(outcome.error.kind).toBe('quota');

    // Atomic rollback: zero orphaned artifacts or snapshots persisted.
    const listedArtifacts = await generations.listArtifacts(created.value.id);
    expect(listedArtifacts.ok && listedArtifacts.value.length).toBe(0);
    const listedSnapshots = await versions.listSnapshots(created.value.id);
    expect(listedSnapshots.ok && listedSnapshots.value.length).toBe(0);

    // Explicit file download fallback remains fully available with exact bytes.
    expect(outcome.fallbackDownloads).not.toBeNull();
    expect(outcome.fallbackDownloads?.pdf.filename).toBe('Quota-Fallback-Resume.pdf');
    expect(outcome.fallbackDownloads?.pdf.bytes).toEqual(pdfBytes);
    expect(outcome.fallbackDownloads?.tex.filename).toMatch(
      /^Quota-Fallback-Resume-\d{4}-\d{2}-\d{2}\.tex$/,
    );
    expect(outcome.fallbackDownloads?.tex.bytes).toEqual(new TextEncoder().encode(source));

    let downloadedName = '';
    triggerBrowserFileDownload(outcome.fallbackDownloads!.pdf, {
      createObjectURL: () => 'blob:fallback-pdf',
      clickLink: (_href, filename) => {
        downloadedName = filename;
      },
      revokeObjectURL: () => undefined,
    });
    expect(downloadedName).toBe('Quota-Fallback-Resume.pdf');
  });
});
