import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { APP_ROUTES } from './routePaths';
import { AppRoutes } from './routes';

function renderRoute(initialPath: string): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe('application routes', () => {
  it('renders Dashboard, Create, Editor, Templates, and Settings routes', () => {
    expect(renderRoute(APP_ROUTES.dashboard)).toContain('ResumeForge');
    expect(renderRoute(APP_ROUTES.create)).toContain('Create resume');
    expect(renderRoute(APP_ROUTES.create)).toContain('Import it from text');
    const importHtml = renderRoute(APP_ROUTES.import);
    expect(importHtml).toContain('Import a resume');
    expect(importHtml).not.toContain('Create blank resume');
    expect(renderRoute(APP_ROUTES.editor)).toContain('Resume editor');
    const editorHtml = renderRoute('/editor/draft-42');
    expect(editorHtml).toContain('Opening your resume…');
    expect(editorHtml).not.toContain('draft-42');
    expect(renderRoute(APP_ROUTES.templates)).toContain('Templates');
    expect(renderRoute(APP_ROUTES.settings)).toContain('Settings');
  });

  it('handles unknown routes with a fallback view and dashboard link', () => {
    const html = renderRoute('/unknown/route');
    expect(html).toContain('Page not found');
    expect(html).toContain('Back to Dashboard');
    expect(html).toContain('href="/"');
  });
});
