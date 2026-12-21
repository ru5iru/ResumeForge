import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderWhenReady } from '../testing/renderWhenReady';
import { APP_ROUTES } from './routePaths';
import { AppRoutes } from './routes';

async function renderRoute(initialPath: string): Promise<string> {
  return renderWhenReady(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe('application routes', () => {
  it('renders Dashboard, Create, Editor, Templates, and Settings routes', async () => {
    expect(await renderRoute(APP_ROUTES.dashboard)).toContain('ResumeForge');
    expect(await renderRoute(APP_ROUTES.create)).toContain('Create resume');
    const createHtml = await renderRoute(APP_ROUTES.create);
    expect(createHtml).toContain('Create blank resume');
    expect(createHtml).toContain('Try a sample resume');
    expect(createHtml).toContain('Import a resume');
    const importHtml = await renderRoute(APP_ROUTES.import);
    expect(importHtml).toContain('Import a resume');
    expect(importHtml).not.toContain('Create blank resume');
    expect(await renderRoute(APP_ROUTES.editor)).toContain('Resume editor');
    const editorHtml = await renderRoute('/editor/draft-42');
    expect(editorHtml).toContain('Opening your resume…');
    expect(editorHtml).not.toContain('draft-42');
    expect(await renderRoute(APP_ROUTES.templates)).toContain('Templates');
    expect(await renderRoute(APP_ROUTES.settings)).toContain('Settings');
  });

  it('handles unknown routes with a fallback view and dashboard link', async () => {
    const html = await renderRoute('/unknown/route');
    expect(html).toContain('Page not found');
    expect(html).toContain('Back to Dashboard');
    expect(html).toContain('href="/"');
  });
});
