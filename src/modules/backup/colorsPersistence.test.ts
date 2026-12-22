import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { resumeDocumentSchema } from '../core';
import { createDatabase } from '../storage/db';
import { createResumeRepository } from '../storage/resumeRepository';
import { buildFullBackupExport } from './fullBackupExport';
import { parseBackupJson } from './backupParser';
import { executeTransactionalRestore } from './transactionalRestore';

const COLORS = { background: '#FAF7F0', text: '#222222', heading: '#14365D' } as const;

function workspace(label: string) {
  const db = createDatabase({
    name: `resumeforge-${label}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  return { db, resumes: createResumeRepository(db) };
}

describe('colour persistence (ADR-0010)', () => {
  it('survives update, reload, duplicate, full backup and restore', async () => {
    const source = workspace('colour-source');
    const created = await source.resumes.create({ title: 'Colour Persistence' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.layout.colors).toBeUndefined();

    const saved = await source.resumes.update(created.value.id, created.value.revision, {
      layout: { ...created.value.layout, colors: COLORS },
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await source.resumes.get(created.value.id);
    expect(reloaded.ok && reloaded.value.layout.colors).toEqual(COLORS);

    const copy = await source.resumes.duplicate(created.value.id);
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    expect(copy.value.layout.colors).toEqual(COLORS);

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

    const target = workspace('colour-target');
    const restored = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: true,
      db: target.db,
    });
    expect(restored.ok).toBe(true);

    const restoredResume = await target.resumes.get(created.value.id);
    expect(restoredResume.ok && restoredResume.value.layout.colors).toEqual(COLORS);
  });

  it('rejects a stored document whose colours are malformed, low-contrast or carry text', async () => {
    const source = workspace('colour-bad');
    const created = await source.resumes.create({ title: 'Bad Colour' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    for (const bad of [
      { text: 'red' },
      { text: '#fff' },
      { text: '#000000}\\write18{id}' },
      { background: '#ffffff' },
      { text: '#CCCCCC' },
      { unknown: '#000000' },
    ]) {
      const result = resumeDocumentSchema.safeParse({
        ...created.value,
        layout: { ...created.value.layout, colors: bad },
      });
      expect(result.success).toBe(false);
    }
  });
});
