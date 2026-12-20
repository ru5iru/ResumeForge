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
      'CONFERENCE TALKS',
      '- Community mentor',
    ].join('\n');

    const report = parseResume(raw);
    const initial = createInitialReviewState(report);

    // Unlabeled name is suggested for confirmation (RF-196) but remains ambiguous & pending; multiple emails remain blank & pending
    expect(initial.fullName.ambiguous).toBe(true);
    expect(initial.fullName.value).toBe('Alex Example');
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

  it('renders Location, Links (with inferred labels), Achievements, Languages, and Publications for individual review', () => {
    const raw = [
      'Name: Alex Rivera',
      'Email: alex.rivera@example.invalid',
      'Location: San Francisco, CA',
      'https://github.com/alex-rivera-demo',
      'https://linkedin.com/in/alex-rivera-demo',
      '',
      'Achievements',
      '- Open Source Tooling Award',
      '',
      'Languages',
      '- English (Native)',
      '',
      'Publications',
      '- Rivera, A. (2024). Offline Pipelines.',
    ].join('\n');

    const report = parseResume(raw);
    const initial = createInitialReviewState(report);

    expect(initial.location.value).toBe('San Francisco, CA');
    expect(initial.location.ambiguous).toBe(false);
    expect(initial.links.map((l) => l.label)).toEqual(['GitHub', 'LinkedIn']);

    const html = renderToStaticMarkup(
      <ImportReviewScreen
        state={initial}
        onChangeState={vi.fn()}
        onAcceptUnambiguous={vi.fn()}
        onCommit={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(html).toContain('San Francisco, CA');
    expect(html).toContain('GitHub');
    expect(html).toContain('LinkedIn');
    expect(html).toContain('Achievements');
    expect(html).toContain('Open Source Tooling Award');
    expect(html).toContain('Languages');
    expect(html).toContain('English (Native)');
    expect(html).toContain('Publications');
    expect(html).toContain('Rivera, A. (2024). Offline Pipelines.');
  });
});
