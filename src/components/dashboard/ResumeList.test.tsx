import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { ResumeList } from './ResumeList';

function renderList(element: React.ReactElement): string {
  return renderToStaticMarkup(<MemoryRouter>{element}</MemoryRouter>);
}

describe('ResumeList', () => {
  it('renders an empty state linking directly to /create when no resumes exist', () => {
    const html = renderList(<ResumeList resumes={[]} />);

    expect(html).toContain('No resumes yet');
    expect(html).toContain('Create your first resume');
    expect(html).toContain('href="/create"');
  });

  it('renders resume cards sorted deterministically by updatedAt descending with editor links', () => {
    const older = {
      ...createEmptyResumeDocument('Older Resume'),
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    };
    const newest = {
      ...createEmptyResumeDocument('Newest Resume'),
      revision: 3,
      createdAt: '2026-01-02T10:00:00.000Z',
      updatedAt: '2026-01-05T14:30:00.000Z',
    };
    const middle = {
      ...createEmptyResumeDocument('Middle Resume'),
      revision: 2,
      createdAt: '2026-01-02T10:00:00.000Z',
      updatedAt: '2026-01-03T12:00:00.000Z',
    };

    const html = renderList(<ResumeList resumes={[older, middle, newest]} />);

    const newestIdx = html.indexOf('Newest Resume');
    const middleIdx = html.indexOf('Middle Resume');
    const olderIdx = html.indexOf('Older Resume');

    expect(newestIdx).toBeGreaterThan(-1);
    expect(middleIdx).toBeGreaterThan(newestIdx);
    expect(olderIdx).toBeGreaterThan(middleIdx);
    expect(html).toContain(`href="/editor/${newest.id}"`);
    expect(html).toContain('Revision 3');
  });

  it('renders accessible loading and error states', () => {
    const loadingHtml = renderList(<ResumeList resumes={[]} loading />);
    expect(loadingHtml).toContain('role="status"');
    expect(loadingHtml).toContain('Loading local resumes…');

    const errorHtml = renderList(
      <ResumeList
        resumes={[]}
        errorMessage="Local IndexedDB storage operation failed."
        onRetry={vi.fn()}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Local IndexedDB storage operation failed.');
    expect(errorHtml).toContain('Retry loading');
  });
});
