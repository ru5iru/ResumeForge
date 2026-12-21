import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createId, type TemplateId } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { applyStarterTemplate } from './applyStarterTemplate';

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepo() {
  const db = createDatabase({
    name: `resumeforge-starter-template-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return { db, repo: createResumeRepository(db) };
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

describe('applyStarterTemplate', () => {
  it('does not write anything when the chosen template is already the default', async () => {
    const { repo } = createTestRepo();
    const created = await repo.create({ title: 'Default' });
    if (!created.ok) throw new Error('create failed');
    const update = vi.fn(repo.update);

    const outcome = await applyStarterTemplate(created.value, created.value.layout.templateId, {
      update,
    });

    expect(outcome).toEqual({ document: created.value, applied: true });
    expect(update).not.toHaveBeenCalled();
  });

  it('applies every registered template exactly like the editor switcher', async () => {
    const { repo } = createTestRepo();
    const nonDefault = defaultTemplateRegistry
      .list()
      .map((meta) => meta.id)
      .filter((id): id is TemplateId => id !== 'classic');
    expect(nonDefault.length).toBeGreaterThan(0);

    for (const templateId of nonDefault) {
      const created = await repo.create({
        title: `Starter ${templateId}`,
        layout: { pageSize: 'Letter' },
      });
      if (!created.ok) throw new Error('create failed');

      const outcome = await applyStarterTemplate(created.value, templateId, repo);

      expect(outcome.applied).toBe(true);
      expect(outcome.document.layout.templateId).toBe(templateId);
      expect(outcome.document.revision).toBe(created.value.revision + 1);
      // Content is untouched; the person's chosen page size survives the template switch.
      expect(outcome.document.title).toBe(`Starter ${templateId}`);
      expect(outcome.document.layout.pageSize).toBe('Letter');
      const stored = await repo.get(created.value.id);
      expect(stored.ok && stored.value.layout.templateId).toBe(templateId);
    }
  });

  it('keeps the new resume with its default layout when the update fails', async () => {
    const { repo } = createTestRepo();
    const created = await repo.create({ title: 'Keep me' });
    if (!created.ok) throw new Error('create failed');
    const failingUpdate = vi.fn(async () => ({
      ok: false as const,
      error: { kind: 'unavailable' as const, message: 'Storage is unavailable.' },
    }));

    const outcome = await applyStarterTemplate(created.value, 'compact', {
      update: failingUpdate as never,
    });

    expect(failingUpdate).toHaveBeenCalledTimes(1);
    expect(outcome.applied).toBe(false);
    expect(outcome.document).toBe(created.value);
    const stored = await repo.get(created.value.id);
    expect(stored.ok && stored.value.layout.templateId).toBe('classic');
  });

  it('does not touch storage for an unknown template id', async () => {
    const { repo } = createTestRepo();
    const created = await repo.create({ title: 'Unknown' });
    if (!created.ok) throw new Error('create failed');
    const update = vi.fn(repo.update);

    const outcome = await applyStarterTemplate(created.value, 'not-a-template' as TemplateId, {
      update,
    });

    expect(outcome.applied).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});
