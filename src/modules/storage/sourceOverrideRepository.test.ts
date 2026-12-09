import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createCustomSourceOverride, resolveSourceWorkspaceState } from '../../components/source';
import { createId, MAX_CUSTOM_SOURCE_LENGTH } from '../core';
import { createDatabase, type ResumeForgeDatabase } from './db';
import { createResumeRepository } from './resumeRepository';
import { createSourceOverrideRepository } from './sourceOverrideRepository';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepos() {
  const db = createDatabase({
    name: `resumeforge-overrides-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return {
    db,
    resumes: createResumeRepository(db),
    overrides: createSourceOverrideRepository(db),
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

describe('sourceOverrideRepository & customSourceModel (RF-110)', () => {
  it('stores custom LaTeX override with base revision/hash and never mutates structured resume data', async () => {
    const { resumes, overrides } = createTestRepos();
    const created = await resumes.create({ title: 'Staff Engineer Resume' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const beforeResume = structuredClone(created.value);
    const arbitraryTex =
      '\\documentclass{article}\n\\begin{document}\nTotally arbitrary custom TeX % \\textbf{Different Name}\n\\end{document}';

    const saved = await overrides.saveOverride({
      resumeId: created.value.id,
      source: arbitraryTex,
      baseRevision: created.value.revision,
      baseHash: HASH_A,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    expect(saved.value.mode).toBe('custom');
    expect(saved.value.detached).toBe(true);
    expect(saved.value.baseRevision).toBe(created.value.revision);
    expect(saved.value.baseHash).toBe(HASH_A);
    expect(saved.value.source).toBe(arbitraryTex);

    // Structured resume record must remain byte-for-byte identical.
    const reloaded = await resumes.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (reloaded.ok) {
      expect(reloaded.value).toEqual(beforeResume);
    }

    const loadedOverride = await overrides.getOverride(created.value.id);
    expect(loadedOverride.ok).toBe(true);
    if (loadedOverride.ok) {
      expect(loadedOverride.value?.source).toBe(arbitraryTex);
    }

    // Pure workspace model resolves custom mode and detects divergence cleanly.
    const aligned = resolveSourceWorkspaceState(
      created.value,
      '\\section{Generated}',
      HASH_A,
      saved.value,
    );
    expect(aligned.mode).toBe('custom');
    expect(aligned.activeSource).toBe(arbitraryTex);
    expect(aligned.diverged).toBe(false);

    const diverged = resolveSourceWorkspaceState(
      created.value,
      '\\section{Regenerated}',
      HASH_B,
      saved.value,
    );
    expect(diverged.diverged).toBe(true);

    // Clearing override returns to generated mode without mutating structured data.
    const cleared = await overrides.clearOverride(created.value.id);
    expect(cleared.ok).toBe(true);
    const afterClear = await overrides.getOverride(created.value.id);
    expect(afterClear.ok && afterClear.value).toBeNull();
  });

  it('rejects missing resumes, invalid hashes, and oversized custom TeX payloads', async () => {
    const { resumes, overrides } = createTestRepos();
    const created = await resumes.create({ title: 'Guardrail Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const missingResume = await overrides.saveOverride({
      resumeId: createId(),
      source: '\\documentclass{article}',
      baseRevision: 1,
      baseHash: HASH_A,
    });
    expect(missingResume.ok).toBe(false);
    if (!missingResume.ok) {
      expect(missingResume.error.kind).toBe('not_found');
    }

    const invalidHash = await overrides.saveOverride({
      resumeId: created.value.id,
      source: '\\documentclass{article}',
      baseRevision: 1,
      baseHash: 'not-a-sha256',
    });
    expect(invalidHash.ok).toBe(false);
    if (!invalidHash.ok) {
      expect(invalidHash.error.kind).toBe('invalid');
    }

    const oversized = await overrides.saveOverride({
      resumeId: created.value.id,
      source: 'x'.repeat(MAX_CUSTOM_SOURCE_LENGTH + 1),
      baseRevision: 1,
      baseHash: HASH_A,
    });
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) {
      expect(oversized.error.kind).toBe('invalid');
    }

    // Pure factory helper validates and preserves base revision/hash without mutating resume.
    const overrideObj = createCustomSourceOverride(created.value, '% custom', HASH_A);
    expect(overrideObj.baseRevision).toBe(created.value.revision);
    expect(overrideObj.baseHash).toBe(HASH_A);
  });
});
