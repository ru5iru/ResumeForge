import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { bytesToBase64, resumeDocumentSchema } from '../core';
import { createDatabase } from '../storage/db';
import { createResumeRepository } from '../storage/resumeRepository';
import { buildFullBackupExport } from './fullBackupExport';
import { parseBackupJson } from './backupParser';
import { executeTransactionalRestore } from './transactionalRestore';

// Smallest JPEG-signature payload the schema accepts; real photos come from processPhotoFile.
const PHOTO = {
  jpegBase64: bytesToBase64(
    new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]),
  ),
  widthPx: 400,
  heightPx: 400,
  altText: 'Headshot',
} as const;

function workspace(label: string) {
  const db = createDatabase({
    name: `resumeforge-${label}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  return { db, resumes: createResumeRepository(db) };
}

describe('photo persistence (ADR-0011)', () => {
  it('survives update, reload, duplicate, full backup and restore', async () => {
    const source = workspace('photo-source');
    const created = await source.resumes.create({ title: 'Photo Persistence' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.photo).toBeUndefined();

    const saved = await source.resumes.update(created.value.id, created.value.revision, {
      photo: PHOTO,
      layout: { ...created.value.layout, photoShape: 'square' },
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await source.resumes.get(created.value.id);
    expect(reloaded.ok && reloaded.value.photo).toEqual(PHOTO);

    const copy = await source.resumes.duplicate(created.value.id);
    expect(copy.ok).toBe(true);
    if (!copy.ok) return;
    expect(copy.value.photo).toEqual(PHOTO);
    expect(copy.value.layout.photoShape).toBe('square');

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

    const target = workspace('photo-target');
    const restored = await executeTransactionalRestore({
      envelope: parsed.envelope,
      decodedArtifacts: parsed.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: true,
      db: target.db,
    });
    expect(restored.ok).toBe(true);

    const restoredResume = await target.resumes.get(created.value.id);
    expect(restoredResume.ok && restoredResume.value.photo).toEqual(PHOTO);
    expect(restoredResume.ok && restoredResume.value.layout.photoShape).toBe('square');
  });

  it('rejects a stored document whose photo is malformed, oversize, not a JPEG or carries a path', async () => {
    const source = workspace('photo-bad');
    const created = await source.resumes.create({ title: 'Bad Photo' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    for (const bad of [
      { ...PHOTO, jpegBase64: 'data:image/jpeg;base64,/9j/AAAA' },
      { ...PHOTO, jpegBase64: bytesToBase64(new Uint8Array([1, 2, 3, 4])) },
      { ...PHOTO, widthPx: 100, heightPx: 100 },
      { ...PHOTO, heightPx: 300 },
      { ...PHOTO, path: '../photo.jpg' },
      { ...PHOTO, altText: 'x'.repeat(121) },
    ]) {
      const result = resumeDocumentSchema.safeParse({
        ...created.value,
        photo: bad,
      });
      expect(result.success).toBe(false);
    }
  });

  it('keeps the photo when other fields are saved and drops it only on explicit removal', async () => {
    const source = workspace('photo-edit');
    const created = await source.resumes.create({ title: 'Photo Edit', photo: PHOTO });
    expect(created.ok && created.value.photo).toEqual(PHOTO);
    if (!created.ok) return;

    const renamed = await source.resumes.update(created.value.id, created.value.revision, {
      title: 'Photo Edit Renamed',
      summary: 'Short summary',
    });
    expect(renamed.ok && renamed.value.photo).toEqual(PHOTO);
    if (!renamed.ok) return;

    const removed = await source.resumes.update(renamed.value.id, renamed.value.revision, {
      photo: undefined,
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.value.photo).toBeUndefined();
    const reloaded = await source.resumes.get(removed.value.id);
    expect(reloaded.ok && reloaded.value.photo).toBeUndefined();
  });
});
