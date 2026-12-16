import { renderToStaticMarkup } from 'react-dom/server';
import { renderWhenReady } from '../testing/renderWhenReady';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from './routes';

describe('AppLayout and SplitPane slots', () => {
  it('renders skip link, header navigation, mobile menu toggle, main slot, and footer', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(html).toContain('Skip to main content');
    expect(html).toContain('aria-label="Primary"');
    expect(html).toContain('aria-controls="primary-nav"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('id="main-content"');
    expect(html).toContain('<footer');
  });

  it('renders responsive SplitPane primary and secondary slots on /editor', async () => {
    const html = await renderWhenReady(
      <MemoryRouter initialEntries={['/editor']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(html).toContain('data-slot="split-primary"');
    expect(html).toContain('data-slot="split-secondary"');
    expect(html).toContain('lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]');
  });
});
