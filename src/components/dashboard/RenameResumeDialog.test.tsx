import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { ResumeList } from './ResumeList';
import { RenameResumeDialog } from './RenameResumeDialog';

describe('RenameResumeDialog and ResumeList actions (RF-206)', () => {
  it('renders a labelled name field prefilled by the effect, Cancel and Save name', () => {
    const html = renderToStaticMarkup(
      <RenameResumeDialog currentTitle="Old name" onCancel={vi.fn()} onConfirm={vi.fn()} />,
    );
    expect(html).toContain('Rename resume');
    expect(html).toContain('Resume name');
    expect(html).toContain('Cancel');
    expect(html).toContain('Save name');
  });

  it('shows a save error inside the dialog as an alert', () => {
    const html = renderToStaticMarkup(
      <RenameResumeDialog
        currentTitle="Old name"
        errorMessage="Resume was modified in another session or tab."
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('modified in another session');
  });

  it('adds Rename and Export backup per resume only when handlers are provided', () => {
    const resume = createEmptyResumeDocument('Platform Engineer');
    const withHandlers = renderToStaticMarkup(
      <MemoryRouter>
        <ResumeList resumes={[resume]} onRequestRename={vi.fn()} onExportBackup={vi.fn()} />
      </MemoryRouter>,
    );
    expect(withHandlers).toContain('aria-label="Rename Platform Engineer"');
    expect(withHandlers).toContain('aria-label="Export backup of Platform Engineer"');

    const without = renderToStaticMarkup(
      <MemoryRouter>
        <ResumeList resumes={[resume]} />
      </MemoryRouter>,
    );
    expect(without).not.toContain('Rename Platform Engineer');
    expect(without).not.toContain('Export backup of');
  });
});
