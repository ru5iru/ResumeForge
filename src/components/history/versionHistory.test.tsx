import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument, createId } from '../../modules/core';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { createVersionRepository } from '../../modules/storage/versionRepository';
import { VersionHistoryPanel } from './VersionHistoryPanel';
import { describeVersionChanges } from './versionDiff';
import {
  restoreVersionSnapshot,
  saveVersionSnapshot,
  validateVersionLabel,
  type VersionHistoryDeps,
} from './versionHistoryActions';

const openDbs: ResumeForgeDatabase[] = [];
afterEach(async () => {
  while (openDbs.length > 0) {
    const db = openDbs.pop();
    if (db) {
      db.close();
      await db.delete();
    }
  }
});

function setup() {
  const db = createDatabase({
    name: `resumeforge-history-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  const resumes = createResumeRepository(db);
  const versions = createVersionRepository(db);
  const deps: VersionHistoryDeps = {
    getResume: (id) => resumes.get(id),
    createSnapshot: (input) => versions.createSnapshot(input),
    getSnapshot: (id) => versions.getSnapshot(id),
    restoreSnapshot: (id, rev) => versions.restoreSnapshot(id, rev),
  };
  return { resumes, versions, deps };
}

describe('describeVersionChanges (RF-207)', () => {
  it('returns nothing for identical content', () => {
    const doc = createEmptyResumeDocument('Same');
    expect(describeVersionChanges(doc, structuredClone(doc))).toEqual([]);
  });

  it('describes title, summary and contact differences in plain language', () => {
    const now = createEmptyResumeDocument('New name');
    const then = { ...createEmptyResumeDocument('Old name'), summary: 'Hello there' };
    const changes = describeVersionChanges(now, then);
    expect(changes.map((c) => c.area)).toEqual(['Resume name', 'Summary']);
    expect(changes[0]?.detail).toBe('"New name" now → "Old name" in this version');
    expect(changes[1]?.detail).toBe('Empty now → 11 characters in this version');
  });
});

describe('version actions (RF-207)', () => {
  it('validates labels: optional, trimmed, max 120, no control characters', () => {
    expect(validateVersionLabel('   ')).toEqual({ ok: true, value: undefined });
    expect(validateVersionLabel(' Acme ')).toEqual({ ok: true, value: 'Acme' });
    expect(validateVersionLabel('x'.repeat(121)).ok).toBe(false);
    expect(validateVersionLabel('a\nb').ok).toBe(false);
  });

  it('saves a version and restores it as a new revision without losing the replaced content', async () => {
    const { resumes, versions, deps } = setup();
    const created = await resumes.create({ title: 'Original', summary: 'First summary' });
    if (!created.ok) throw new Error('create failed');
    const id = created.value.id;

    const saved = await saveVersionSnapshot(id, 'Before edits', 'generated', deps);
    expect(saved.ok).toBe(true);

    const edited = await resumes.update(id, created.value.revision, {
      title: 'Edited',
      summary: 'Second summary',
    });
    if (!edited.ok) throw new Error('update failed');
    if (!saved.ok) throw new Error('save failed');

    const restored = await restoreVersionSnapshot(id, saved.value.id, 'generated', deps);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.value.title).toBe('Original');
    expect(restored.value.summary).toBe('First summary');
    expect(restored.value.revision).toBe(edited.value.revision + 1);

    // The replaced "Edited" content survives as a safety snapshot
    const list = await versions.listSnapshots(id);
    if (!list.ok) throw new Error('list failed');
    const safety = list.value.find((s) => s.label?.startsWith('Before restoring'));
    expect(safety?.document.title).toBe('Edited');
    expect(safety?.document.summary).toBe('Second summary');
    expect(list.value).toHaveLength(2);
  });

  it('changes nothing when the safety snapshot cannot be created', async () => {
    const { resumes, deps } = setup();
    const created = await resumes.create({ title: 'Keep me' });
    if (!created.ok) throw new Error('create failed');
    const saved = await saveVersionSnapshot(created.value.id, '', 'generated', deps);
    if (!saved.ok) throw new Error('save failed');
    const restoreSnapshot = vi.fn();
    const result = await restoreVersionSnapshot(created.value.id, saved.value.id, 'generated', {
      ...deps,
      createSnapshot: async () => ({
        ok: false,
        error: { kind: 'quota', message: 'Storage is full.' },
      }),
      restoreSnapshot,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain('Nothing was restored');
    expect(restoreSnapshot).not.toHaveBeenCalled();
  });

  it('refuses a snapshot from another resume and reports a missing snapshot', async () => {
    const { resumes, deps } = setup();
    const a = await resumes.create({ title: 'A' });
    const b = await resumes.create({ title: 'B' });
    if (!a.ok || !b.ok) throw new Error('create failed');
    const snap = await saveVersionSnapshot(a.value.id, '', 'generated', deps);
    if (!snap.ok) throw new Error('save failed');

    const wrong = await restoreVersionSnapshot(b.value.id, snap.value.id, 'generated', deps);
    expect(wrong).toEqual({ ok: false, message: 'That version belongs to a different resume.' });
    const missing = await restoreVersionSnapshot(a.value.id, createId(), 'generated', deps);
    expect(missing.ok).toBe(false);
  });

  it('reports a conflict if the resume changed while restoring', async () => {
    const { resumes, deps } = setup();
    const created = await resumes.create({ title: 'Racy' });
    if (!created.ok) throw new Error('create failed');
    const snap = await saveVersionSnapshot(created.value.id, '', 'generated', deps);
    if (!snap.ok) throw new Error('save failed');
    const result = await restoreVersionSnapshot(created.value.id, snap.value.id, 'generated', {
      ...deps,
      restoreSnapshot: async () => ({
        ok: false,
        error: { kind: 'conflict', message: 'Resume was modified in another session or tab.' },
      }),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain('modified in another');
  });
});

describe('VersionHistoryPanel markup (RF-207)', () => {
  it('renders the heading, optional name field, Save version and a loading state', () => {
    const html = renderToStaticMarkup(
      <VersionHistoryPanel
        document={createEmptyResumeDocument('Panel')}
        sourceMode="generated"
        onBeforeAction={async () => true}
        onRestored={vi.fn()}
      />,
    );
    expect(html).toContain('Version history');
    expect(html).toContain('Version name (optional)');
    expect(html).toContain('Save version');
    expect(html).toContain('Loading versions');
  });
});
