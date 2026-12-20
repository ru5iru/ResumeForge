import { describe, expect, it } from 'vitest';
import sampleFixture from '../../../fixtures/sample-resume.json';
import {
  createEmptyResumeDocument,
  parseResumeDocument,
  RESUME_SCHEMA_VERSION,
  STANDARD_SECTION_KEYS,
} from './index';

describe('canonical ResumeDocument schema (v1)', () => {
  it('parses the synthetic sample-resume.json fixture and createEmptyResumeDocument()', () => {
    const fixtureResult = parseResumeDocument(sampleFixture);
    expect(fixtureResult.ok).toBe(true);
    if (fixtureResult.ok) {
      expect(fixtureResult.value.schemaVersion).toBe(RESUME_SCHEMA_VERSION);
      expect(fixtureResult.value.contact.fullName).toBe('Alex Example');
      expect(fixtureResult.value.customSections).toHaveLength(1);
      expect(fixtureResult.value.sectionOrder).toContain(
        'custom:99999999-9999-4999-8999-999999999991',
      );
      expect(fixtureResult.value.hiddenSections).toEqual(['publications', 'volunteer']);
    }

    const emptyDoc = createEmptyResumeDocument('Draft CV');
    const emptyResult = parseResumeDocument(emptyDoc);
    expect(emptyResult.ok).toBe(true);
    if (emptyResult.ok) {
      expect(emptyResult.value.title).toBe('Draft CV');
      expect(emptyResult.value.sectionOrder).toEqual([...STANDARD_SECTION_KEYS]);
    }
  });

  it('explicitly flags future and unknown schemaVersion values as unsupported_version', () => {
    for (const version of [2, 99, 0]) {
      const result = parseResumeDocument({ ...sampleFixture, schemaVersion: version });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.kind).toBe('unsupported_version');
        if (result.kind === 'unsupported_version') {
          expect(result.foundVersion).toBe(version);
          expect(result.supportedVersion).toBe(1);
        }
      }
    }
  });

  it('rejects malformed payloads, missing/duplicate/unregistered sectionOrder keys, and extra root fields', () => {
    // Non-object / null / missing schemaVersion
    for (const malformed of [null, undefined, 'not-an-object', [], {}]) {
      const res = parseResumeDocument(malformed);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.kind).toBe('invalid');
      }
    }

    // Missing a registered custom section in sectionOrder
    const missingCustomOrder = parseResumeDocument({
      ...sampleFixture,
      sectionOrder: [...STANDARD_SECTION_KEYS],
    });
    expect(missingCustomOrder.ok).toBe(false);
    if (!missingCustomOrder.ok) {
      expect(missingCustomOrder.kind).toBe('invalid');
    }

    // Duplicate section key in sectionOrder
    const duplicateOrder = parseResumeDocument({
      ...sampleFixture,
      sectionOrder: [...sampleFixture.sectionOrder, 'summary'],
    });
    expect(duplicateOrder.ok).toBe(false);

    // Unregistered custom key in hiddenSections
    const badHidden = parseResumeDocument({
      ...sampleFixture,
      hiddenSections: ['custom:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
    });
    expect(badHidden.ok).toBe(false);

    // Extra root property rejected by .strict()
    const extraRoot = parseResumeDocument({
      ...sampleFixture,
      unexpectedField: true,
    });
    expect(extraRoot.ok).toBe(false);
  });
});
