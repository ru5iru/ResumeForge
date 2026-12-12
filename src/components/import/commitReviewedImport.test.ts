import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { createId, toCustomSectionKey } from '../../modules/core';
import { parseResume } from '../../modules/parser';
import { createDatabase, type ResumeForgeDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import {
  commitReviewedImport,
  RAW_IMPORT_NOTES_HEADING,
  UNASSIGNED_IMPORT_LINES_HEADING,
} from './commitReviewedImport';
import { createInitialReviewState, type ImportReviewState } from './reviewModel';

const openDbs: ResumeForgeDatabase[] = [];

function createTestRepo() {
  const db = createDatabase({
    name: `resumeforge-commit-import-${createId()}`,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  openDbs.push(db);
  return createResumeRepository(db);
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

describe('commitReviewedImport', () => {
  it('saves ONLY accepted fields and omits pending, rejected, and unretained raw text', async () => {
    const repo = createTestRepo();
    const raw = [
      'Name: Alex Example',
      'Email: alex@example.invalid',
      'Phone: (555) 010-1234',
      '',
      'SUMMARY',
      'Systems engineer building deterministic tools.',
      '',
      'SKILLS',
      'Languages: C++, TypeScript',
    ].join('\n');

    const report = parseResume(raw);
    const initial = createInitialReviewState(report);

    // Accept ONLY fullName and skills; reject email; leave phone & summary pending; retainRawText = false
    const reviewed: ImportReviewState = {
      ...initial,
      title: 'Approved Resume',
      retainRawText: false,
      fullName: { ...initial.fullName, decision: 'accepted' },
      email: { ...initial.email, decision: 'rejected' },
      phone: { ...initial.phone, decision: 'pending' },
      skills: initial.skills.map((item) => ({ ...item, decision: 'accepted' })),
    };

    const result = await commitReviewedImport(reviewed, repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.title).toBe('Approved Resume');
    expect(result.value.revision).toBe(1);
    expect(result.value.contact.fullName).toBe('Alex Example');
    expect(result.value.contact.email).toBeUndefined();
    expect(result.value.contact.phone).toBeUndefined();
    expect(result.value.summary).toBeUndefined();
    expect(result.value.skills).toHaveLength(1);
    expect(result.value.skills[0]?.items.map((i) => i.text)).toEqual(['C++', 'TypeScript']);
    expect(result.value.customSections).toEqual([]);
  });

  it('honors retainRawText: true by storing raw lines in a hidden reference custom section', async () => {
    const repo = createTestRepo();
    const report = parseResume('Name: Jordan Patel\nUnparsed note line');
    const initial = createInitialReviewState(report);

    const reviewed: ImportReviewState = {
      ...initial,
      retainRawText: true,
      fullName: { ...initial.fullName, decision: 'accepted' },
    };

    const result = await commitReviewedImport(reviewed, repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const notesSection = result.value.customSections.find(
      (section) => section.heading === RAW_IMPORT_NOTES_HEADING,
    );
    expect(notesSection).toBeDefined();
    if (notesSection) {
      expect(notesSection.entries.map((e) => e.text)).toContain('L2: Unparsed note line');
      expect(result.value.hiddenSections).toContain(toCustomSectionKey(notesSection.id));
    }
  });

  it('carries forward unparsed lines from accepted experience blocks visibly so no source line is lost (RF-195)', async () => {
    const repo = createTestRepo();
    const raw = [
      'Name: Jordan Taylor',
      '',
      'EXPERIENCE',
      'Led platform reliability across Acme Ltd',
      '- Built deterministic local tools',
    ].join('\n');

    const report = parseResume(raw);
    const initial = createInitialReviewState(report);

    // Accept every experience card without manually filling company/role
    const reviewed: ImportReviewState = {
      ...initial,
      fullName: { ...initial.fullName, decision: 'accepted' },
      experience: initial.experience.map((item) => ({ ...item, decision: 'accepted' })),
    };

    const result = await commitReviewedImport(reviewed, repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const unassignedSection = result.value.customSections.find(
      (section) => section.heading === UNASSIGNED_IMPORT_LINES_HEADING,
    );
    expect(unassignedSection).toBeDefined();
    expect(unassignedSection?.entries.some((e) => e.text.includes('Acme Ltd'))).toBe(true);
    // Carried unassigned lines are visible (not hidden)
    if (unassignedSection) {
      expect(result.value.hiddenSections).not.toContain(toCustomSectionKey(unassignedSection.id));
    }
  });
});
