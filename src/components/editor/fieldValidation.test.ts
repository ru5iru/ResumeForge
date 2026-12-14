import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { validateAndNormalizeContactForm } from './contactFormModel';

describe('RF-218: field-level validation with friendly wording', () => {
  it('requires full name and includes limit and example on over-long fields', () => {
    const emptyName = validateAndNormalizeContactForm({
      fullName: '   ',
      email: 'ada@example.com',
      phone: '+1 555-0100',
      location: 'London',
      links: [],
    });
    expect(emptyName.ok).toBe(false);
    if (!emptyName.ok) {
      expect(emptyName.fieldErrors.fullName).toContain('Full name');
      expect(emptyName.fieldErrors.fullName).toContain('Jordan Taylor');
    }

    const hugeName = validateAndNormalizeContactForm({
      fullName: 'A'.repeat(5000),
      email: 'not-an-email',
      phone: '1'.repeat(80),
      location: 'L'.repeat(250),
      links: [{ id: '11111111-1111-4111-8111-111111111111', label: 'G'.repeat(150), url: 'bad' }],
    });
    expect(hugeName.ok).toBe(false);
    if (!hugeName.ok) {
      expect(hugeName.fieldErrors.fullName).toContain('200');
      expect(hugeName.fieldErrors.fullName).toContain('5,000');
      expect(hugeName.fieldErrors.email).toContain('Email');
      expect(hugeName.fieldErrors.email).toContain('jordan@example.com');
      expect(hugeName.fieldErrors.phone).toContain('64');
      expect(hugeName.fieldErrors.location).toContain('200');
      expect(hugeName.fieldErrors.links?.[0]?.label).toContain('120');
      expect(hugeName.fieldErrors.links?.[0]?.url).toContain('https://');
    }
  });

  it('returns a plain field-level message instead of generic validation wording from repository', async () => {
    const db = createDatabase({
      name: `rf218-test-${Date.now()}`,
      indexedDB: new IDBFactory(),
      IDBKeyRange,
    });
    const repo = createResumeRepository(db);
    try {
      const result = await repo.create({ title: 'T'.repeat(250) });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('invalid');
        expect(result.error.message).not.toContain('Resume document failed validation');
        expect(result.error.message.toLowerCase()).toContain('title');
      }
    } finally {
      await db.delete();
    }
  });
});
