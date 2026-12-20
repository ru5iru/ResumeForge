import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { buildFullBackupExport, executeTransactionalRestore, parseBackupJson } from '../backup';
import { createId } from '../core';
import { createDatabase } from './db';
import { createResumeRepository } from './resumeRepository';

describe('RF-279: light resume variants (independent copy, parent delete, backup restore)', () => {
  it('duplicates as an independent variant copy and converts to standalone when parent is deleted', async () => {
    const db = createDatabase({
      name: `rf279-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    const repo = createResumeRepository(db);

    const parentRes = await repo.create({
      title: 'Core CV',
      summary: 'Original base summary.',
    });
    expect(parentRes.ok).toBe(true);
    if (!parentRes.ok) return;

    const variantRes = await repo.duplicate(parentRes.value.id, {
      asVariant: true,
      variantLabel: 'Frontend',
    });
    expect(variantRes.ok).toBe(true);
    if (!variantRes.ok) return;

    expect(variantRes.value.id).not.toBe(parentRes.value.id);
    expect(variantRes.value.variantOf).toBe(parentRes.value.id);
    expect(variantRes.value.variantLabel).toBe('Frontend');
    expect(variantRes.value.summary).toBe('Original base summary.');

    // Editing the variant never mutates the parent
    const updatedVariant = await repo.update(variantRes.value.id, variantRes.value.revision, {
      summary: 'Frontend tailored summary.',
    });
    expect(updatedVariant.ok).toBe(true);
    const reloadedParent = await repo.get(parentRes.value.id);
    expect(reloadedParent.ok).toBe(true);
    if (reloadedParent.ok) {
      expect(reloadedParent.value.summary).toBe('Original base summary.');
    }

    // Deleting the parent leaves the variant intact as a standalone resume
    const deleted = await repo.delete(parentRes.value.id);
    expect(deleted.ok).toBe(true);
    const standalone = await repo.get(variantRes.value.id);
    expect(standalone.ok).toBe(true);
    if (standalone.ok) {
      expect(standalone.value.variantOf).toBeUndefined();
      expect(standalone.value.summary).toBe('Frontend tailored summary.');
    }

    db.close();
  });

  it('keeps variantOf when parent exists in backup and ignores it when restored without parent', async () => {
    const db1 = createDatabase({
      name: `rf279-bk1-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    const repo1 = createResumeRepository(db1);
    const parentRes = await repo1.create({ title: 'Master CV' });
    expect(parentRes.ok).toBe(true);
    if (!parentRes.ok) return;
    const variantRes = await repo1.duplicate(parentRes.value.id, {
      asVariant: true,
      variantLabel: 'Backend',
    });
    expect(variantRes.ok).toBe(true);
    if (!variantRes.ok) return;

    // 1. Backup with both parent and variant -> keeps variantOf
    const fullExport = await buildFullBackupExport({
      resumes: [parentRes.value, variantRes.value],
      sourceOverrides: [],
      versions: [],
      artifacts: [],
      preferences: [],
    });
    expect(fullExport.ok).toBe(true);
    if (!fullExport.ok) return;
    const parsedFull = await parseBackupJson(fullExport.json);
    expect(parsedFull.ok).toBe(true);
    if (!parsedFull.ok) return;

    const dbWithParent = createDatabase({
      name: `rf279-restore-both-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    const restoreBoth = await executeTransactionalRestore({
      envelope: parsedFull.envelope,
      decodedArtifacts: [],
      mode: 'replace-all',
      explicitConfirmation: true,
      db: dbWithParent,
    });
    expect(restoreBoth.ok).toBe(true);
    const restoredWithParent = await createResumeRepository(dbWithParent).get(variantRes.value.id);
    expect(restoredWithParent.ok).toBe(true);
    if (restoredWithParent.ok) {
      expect(restoredWithParent.value.variantOf).toBe(parentRes.value.id);
    }

    // 2. Backup with ONLY the variant (no parent) -> strips dangling variantOf
    const soloExport = await buildFullBackupExport({
      resumes: [variantRes.value],
      sourceOverrides: [],
      versions: [],
      artifacts: [],
      preferences: [],
    });
    expect(soloExport.ok).toBe(true);
    if (!soloExport.ok) return;
    const parsedSolo = await parseBackupJson(soloExport.json);
    expect(parsedSolo.ok).toBe(true);
    if (!parsedSolo.ok) return;

    const dbSolo = createDatabase({
      name: `rf279-restore-solo-${createId()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    const restoreSolo = await executeTransactionalRestore({
      envelope: parsedSolo.envelope,
      decodedArtifacts: [],
      mode: 'replace-all',
      explicitConfirmation: true,
      db: dbSolo,
    });
    expect(restoreSolo.ok).toBe(true);
    const restoredSolo = await createResumeRepository(dbSolo).get(variantRes.value.id);
    expect(restoredSolo.ok).toBe(true);
    if (restoredSolo.ok) {
      expect(restoredSolo.value.variantOf).toBeUndefined();
    }

    db1.close();
    dbWithParent.close();
    dbSolo.close();
  });
});
