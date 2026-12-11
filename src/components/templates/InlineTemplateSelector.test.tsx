import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { InlineTemplateSelector } from './InlineTemplateSelector';

describe('InlineTemplateSelector', () => {
  it('renders all four templates with aria-pressed on the active template', () => {
    const html = renderToStaticMarkup(
      <InlineTemplateSelector selectedTemplateId="modern" onSelectTemplate={vi.fn()} />,
    );

    expect(html).toContain('data-slot="inline-template-selector"');
    expect(html).toContain('Classic');
    expect(html).toContain('Modern');
    expect(html).toContain('Professional');
    expect(html).toContain('Academic');
    expect(html).toContain('data-template-option="modern"');
    expect(html).toContain('aria-pressed="true"');
  });

  it('surfaces custom-source disclosure and warning alerts without hiding controls', () => {
    const html = renderToStaticMarkup(
      <InlineTemplateSelector
        selectedTemplateId="classic"
        hasCustomSourceOverride={true}
        warningMessage="Confirm before replacing custom LaTeX source."
        onSelectTemplate={vi.fn()}
      />,
    );

    expect(html).toContain('data-slot="inline-template-custom-note"');
    expect(html).toContain('Custom LaTeX source mode is active');
    expect(html).toContain('data-slot="inline-template-warning"');
    expect(html).toContain('Confirm before replacing custom LaTeX source.');
  });
});
