import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDefaultLayoutSettings } from '../../modules/core';
import { FormattingSettingsForm } from './FormattingSettingsForm';
import { describePageFit } from './formattingSettingsModel';

describe('describePageFit (RF-306)', () => {
  it('asks for a compile when there is no result', () => {
    expect(describePageFit(null)).toEqual({
      tone: 'neutral',
      text: 'Compile a PDF to see the page count for these settings.',
    });
    expect(describePageFit(undefined).tone).toBe('neutral');
  });

  it('reports one page as good and several pages as a warning with a hint', () => {
    expect(describePageFit({ pageCount: 1, stale: false })).toEqual({
      tone: 'good',
      text: 'Last compile: Fits on 1 page.',
    });
    const two = describePageFit({ pageCount: 2, stale: false });
    expect(two.tone).toBe('warn');
    expect(two.text).toContain('2 pages');
    expect(two.text).toContain('Tighter spacing or margins');
  });

  it('marks a result stale and neutral once settings changed', () => {
    const stale = describePageFit({ pageCount: 2, stale: true });
    expect(stale.tone).toBe('neutral');
    expect(stale.text).toContain('compile again to update');
  });

  it('never invents a count for a missing, zero or fractional value', () => {
    for (const pageCount of [null, 0, -1, 1.5, Number.NaN]) {
      const message = describePageFit({ pageCount, stale: false });
      expect(message.tone).toBe('neutral');
      expect(message.text).toContain('no page count');
    }
  });
});

describe('FormattingSettingsForm page-fit line', () => {
  const layout = createDefaultLayoutSettings();
  const render = (pageFit?: { pageCount: number | null; stale: boolean } | null) =>
    renderToStaticMarkup(
      <FormattingSettingsForm
        layout={layout}
        saving={false}
        onSaveLayout={() => undefined}
        {...(pageFit === undefined ? {} : { pageFit })}
      />,
    );

  it('renders a status line in every state', () => {
    expect(render()).toContain('data-slot="page-fit"');
    expect(render()).toContain('Compile a PDF to see the page count');
    expect(render({ pageCount: 1, stale: false })).toContain('data-tone="good"');
    expect(render({ pageCount: 3, stale: false })).toContain('3 pages');
    expect(render({ pageCount: 3, stale: true })).toContain('data-tone="neutral"');
  });
});
