import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ChecklistReopenButton } from './FirstResumeChecklist';

describe('ChecklistReopenButton (RF-323)', () => {
  it('renders a named, focusable button', () => {
    const html = renderToStaticMarkup(<ChecklistReopenButton onReopen={() => undefined} />);
    expect(html).toContain('<button');
    expect(html).toContain('Show getting started');
    expect(html).toContain('data-slot="first-resume-checklist-reopen"');
    expect(html).not.toMatch(/ disabled(=| |>)/);
  });
});
