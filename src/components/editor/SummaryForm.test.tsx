import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { resumeRepository } from '../../modules/storage';
import { SummaryForm } from './SummaryForm';
import {
  MAX_SUMMARY_LENGTH,
  normalizeSummaryForSave,
  validateSummaryForm,
} from './summaryFormModel';

describe('SummaryForm (RF-069)', () => {
  it('preserves multiline line breaks across validation and IndexedDB persistence', async () => {
    const created = await resumeRepository.create({ title: 'Summary Multiline Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const multilineInput = 'Line one overview.\r\n\r\nLine two impact.\nLine three architecture.';
    const validated = validateSummaryForm({ summary: multilineInput });
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const expectedNormalized = 'Line one overview.\n\nLine two impact.\nLine three architecture.';
    expect(validated.summary).toBe(expectedNormalized);

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      summary: validated.summary,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    expect(reloaded.value.summary).toBe(expectedNormalized);

    // Clearing to whitespace-only excludes summary from the saved document
    const blankValidated = validateSummaryForm({ summary: '   \n\t  \r\n ' });
    expect(blankValidated).toEqual({ ok: true, summary: undefined });

    const cleared = await resumeRepository.update(reloaded.value.id, reloaded.value.revision, {
      summary: blankValidated.ok ? blankValidated.summary : undefined,
    });
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;

    const reloadedCleared = await resumeRepository.get(created.value.id);
    expect(reloadedCleared.ok).toBe(true);
    if (!reloadedCleared.ok) return;
    expect(reloadedCleared.value.summary).toBeUndefined();
  });

  it('rejects summaries exceeding 5000 characters or containing disallowed control characters', () => {
    expect(normalizeSummaryForSave('')).toBeUndefined();
    expect(normalizeSummaryForSave('  \n\t  ')).toBeUndefined();

    const tooLong = validateSummaryForm({ summary: 'a'.repeat(MAX_SUMMARY_LENGTH + 1) });
    expect(tooLong.ok).toBe(false);

    const withNullByte = validateSummaryForm({ summary: 'Valid line\u0000injected' });
    expect(withNullByte.ok).toBe(false);
  });

  it('renders multiline textarea preserving line breaks and shows blank exclusion hint when empty', () => {
    const multilineHtml = renderToStaticMarkup(
      <SummaryForm
        initialSummary={'First paragraph.\n\nSecond paragraph.'}
        saving={false}
        onSaveSummary={() => {}}
      />,
    );

    expect(multilineHtml).toContain('<textarea');
    expect(multilineHtml).toContain('First paragraph.\n\nSecond paragraph.');
    expect(multilineHtml).toContain('35 / 5000 characters');

    const blankHtml = renderToStaticMarkup(
      <SummaryForm initialSummary={undefined} saving={false} onSaveSummary={() => {}} />,
    );
    expect(blankHtml).toContain('Blank summary will be excluded from the saved document.');
  });
});
