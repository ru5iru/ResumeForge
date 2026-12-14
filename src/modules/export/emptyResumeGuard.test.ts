import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../core';
import { assessResumeCompleteness } from './emptyResumeGuard';

describe('RF-217: assessResumeCompleteness', () => {
  it('flags both missing name and empty sections on a blank resume', () => {
    const doc = createEmptyResumeDocument('Test Resume');
    const result = assessResumeCompleteness(doc);

    expect(result.missingName).toBe(true);
    expect(result.allSectionsEmpty).toBe(true);
    expect(result.needsWarning).toBe(true);
    expect(result.reasons).toHaveLength(2);
    expect(result.summaryMessage).toContain('Your name is blank.');
    expect(result.summaryMessage).toContain('All resume sections are empty');
  });

  it('flags empty sections when only the name is filled', () => {
    const doc = createEmptyResumeDocument('Test Resume');
    const withName = { ...doc, contact: { ...doc.contact, fullName: 'Ada Lovelace' } };
    const result = assessResumeCompleteness(withName);

    expect(result.missingName).toBe(false);
    expect(result.allSectionsEmpty).toBe(true);
    expect(result.needsWarning).toBe(true);
    expect(result.reasons).toHaveLength(1);
  });

  it('flags missing name when a section has content but name is blank', () => {
    const doc = createEmptyResumeDocument('Test Resume');
    const withSummary = { ...doc, summary: 'Deterministic systems engineer.' };
    const result = assessResumeCompleteness(withSummary);

    expect(result.missingName).toBe(true);
    expect(result.allSectionsEmpty).toBe(false);
    expect(result.needsWarning).toBe(true);
    expect(result.reasons).toEqual(['Your name is blank.']);
  });

  it('returns no warning when both name and at least one visible section have content', () => {
    const doc = createEmptyResumeDocument('Test Resume');
    const complete = {
      ...doc,
      contact: { ...doc.contact, fullName: 'Ada Lovelace' },
      summary: 'Deterministic systems engineer.',
    };
    const result = assessResumeCompleteness(complete);

    expect(result.needsWarning).toBe(false);
    expect(result.reasons).toEqual([]);
    expect(result.summaryMessage).toBeNull();
  });

  it('skips structured completeness warning in custom LaTeX mode when source is non-empty', () => {
    const doc = createEmptyResumeDocument('Test Resume');
    const result = assessResumeCompleteness(doc, {
      sourceMode: 'custom',
      customSource: '\\documentclass{article}\\begin{document}Custom\\end{document}',
    });

    expect(result.needsWarning).toBe(false);
  });
});
