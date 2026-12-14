import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ContactForm } from './ContactForm';
import { SummaryForm } from './SummaryForm';

describe('RF-219: status message suppression on error', () => {
  it('never renders a success status message alongside an error in ContactForm', () => {
    const html = renderToStaticMarkup(
      <ContactForm
        initialContact={{ fullName: 'Ada Lovelace', links: [] }}
        saving={false}
        statusMessage="Saved contact"
        errorMessage="Storage quota exceeded."
        onSaveContact={vi.fn()}
      />,
    );
    expect(html).toContain('Storage quota exceeded.');
    expect(html).not.toContain('Saved contact');
  });

  it('never renders a success status message alongside an error in SummaryForm', () => {
    const html = renderToStaticMarkup(
      <SummaryForm
        initialSummary="Systems engineer"
        saving={false}
        statusMessage="Saved summary"
        errorMessage="Storage quota exceeded."
        onSaveSummary={vi.fn()}
      />,
    );
    expect(html).toContain('Storage quota exceeded.');
    expect(html).not.toContain('Saved summary');
  });
});
