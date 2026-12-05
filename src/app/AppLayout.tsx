import { useState } from 'react';
import type { MouseEvent } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { Button, cn } from '../components/ui';
import { APP_ROUTES } from './routePaths';

const NAV_ITEMS = [
  { to: APP_ROUTES.dashboard, label: 'Dashboard', end: true },
  { to: APP_ROUTES.create, label: 'Create', end: false },
  { to: APP_ROUTES.editor, label: 'Editor', end: false },
  { to: APP_ROUTES.templates, label: 'Templates', end: false },
  { to: APP_ROUTES.settings, label: 'Settings', end: false },
] as const;

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  function handleSkipToMain(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    const main = document.getElementById('main-content');
    main?.focus();
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <a
        href="#main-content"
        onClick={handleSkipToMain}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-fg focus:no-underline"
      >
        Skip to main content
      </a>

      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              to={APP_ROUTES.dashboard}
              onClick={() => setMenuOpen(false)}
              className="text-base font-bold text-text no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              ResumeForge
            </Link>
            <span className="rounded-sm border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-text-muted">
              Local-only
            </span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="md:hidden"
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? 'Close menu' : 'Menu'}
          </Button>

          <nav
            id="primary-nav"
            aria-label="Primary"
            className={cn(
              'w-full flex-col gap-1 pt-2 md:flex md:w-auto md:flex-row md:items-center md:gap-1.5 md:pt-0',
              menuOpen ? 'flex' : 'hidden',
            )}
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'rounded-sm px-3 py-1.5 text-sm font-medium no-underline transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                    isActive ? 'bg-accent text-accent-fg' : 'text-text hover:bg-surface-muted',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <Outlet />
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-text-muted">
          <span>ResumeForge · Browser-local LaTeX resume builder</span>
          <span>No cloud backend, analytics, or external font requests</span>
        </div>
      </footer>
    </div>
  );
}
