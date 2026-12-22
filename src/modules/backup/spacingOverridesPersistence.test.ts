import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { resumeDocumentSchema } from '../core';
import { createDatabase } from '../storage/db';
import { createResumeRepository } from '../storage/resumeRepository';
import { buildFullBackupExport } from './fullBackupExport';
import { parseBackupJson } from './backupParser';
import { executeTransactionalRestore } from './transactionalRestore';

const OVERRIDES = {
  lineSpread: 1.2,
  paragraphGapPt: 5,
  sectionGapPt: 14,
  entryGapPt: 9,
  bulletGapPt: 1.5,
} as const;

function workspace(label: string) {
  const db = createDatabase({
    name: `resumeforge-${label}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  return { db, resumes: createResumeRepository(db) };
}

describe('spacingOverrides persistence (ADR-0009)', () => {
  it('survives update, reload, duplicate, full backup and restore', async () => {
    const source = workspace('spacing-source');
    const created = await source.resumes.create({ title: 'Spacing Persistence' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.layout.spacingOverrides).toBeUndefined();

    const saved = await source.resumes.update(created.value.id, created.value.revision, {
      layout: { ...created.value.layout, spacingOverrides: OVERRIDES },
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await source.resumes.get(created.value.id);
    expect(reloaded.ok && reloaded.value.layout.spacingOverrides).toEqual(OVERRIDES);

    const copy = await source.resumes.duplicate(created.value.id);
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    expect(copy.value.layout.spacingOverrides).toEqual(OVERRIDES);

    const exported = await buildFullBackupExport({
      resumes: [saved.value],
      sourceOverrides: [],
      preferences: [],
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const parsed = await parseBackupJson(exported.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const target = workspace('spacing-target');
    const restored = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: true,
      db: target.db,
    });
    expect(restored.ok).toBe(true);

    const restoredResume = await target.resumes.get(created.value.id);
    expect(restoredResume.ok && restoredResume.value.layout.spacingOverrides).toEqual(OVERRIDES);
  });

  it('rejects a stored document whose overrides are out of range or carry text', async () => {
    const source = workspace('spacing-bad');
    const created = await source.resumes.create({ title: 'Bad Spacing' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    for (const bad of [
      { sectionGapPt: '1pt}\\write18{id}' },
      { sectionGapPt: 99 },
      { lineSpread: 1.07 },
      { unknown: 1 },
    ]) {
      const result = resumeDocumentSchema.safeParse({
        ...created.value,
        layout: { ...created.value.layout, spacingOverrides: bad },
      });
      expect(result.success).toBe(false);
    }
  });
});
