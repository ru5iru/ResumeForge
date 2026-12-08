import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseResume } from '../../modules/parser';
import { ImportReviewScreen } from './ImportReviewScreen';
import { acceptAllUnambiguous, createInitialReviewState } from './reviewModel';

describe('ImportReviewScreen and reviewModel', () => {
  it('never silently applies ambiguous fields and renders candidate controls side-by-side with source lines', () => {
    const raw = [
      'Alex Example',
      'Email: work@example.invalid | home@example.invalid',
      '',
      'SUMMARY',
      'Local-first systems engineer.',
      '',
      'VOLUNTEERING',
      '- Community mentor',
    ].join('\n');

    const report = parseResume(raw);
    const initial = createInitialReviewState(report);

    // Unlabeled name and multiple emails must be marked ambiguous and left blank + pending
    expect(initial.fullName.ambiguous).toBe(true);
    expect(initial.fullName.value).toBe('');
    expect(initial.fullName.decision).toBe('pending');
    expect(initial.email.ambiguous).toBe(true);
    expect(initial.email.value).toBe('');
    expect(initial.retainRawText).toBe(false);

    // Bulk-accepting unambiguous fields accepts Summary, but NEVER accepts ambiguous fields or custom sections
    const afterAuto = acceptAllUnambiguous(initial);
    expect(afterAuto.summary?.decision).toBe('accepted');
    expect(afterAuto.fullName.decision).toBe('pending');
    expect(afterAuto.email.decision).toBe('pending');
    expect(afterAuto.customSections[0]?.decision).toBe('pending');

    const html = renderToStaticMarkup(
      <ImportReviewScreen
        state={afterAuto}
        onChangeState={vi.fn()}
        onAcceptUnambiguous={vi.fn()}
        onCommit={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(html).toContain('Review parsed candidates');
    expect(html).toContain('Original source text');
    expect(html).toContain('Needs review (ambiguous)');
    expect(html).toContain('data-slot="split-primary"');
    expect(html).toContain('data-slot="split-secondary"');
    expect(html).toContain('Alex Example');
    expect(html).toContain('Unparsed lines retained for manual entry');
  });
});
