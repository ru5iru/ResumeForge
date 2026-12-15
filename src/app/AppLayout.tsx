import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { AppUpdateBanner, useAppUpdate } from '../components/offline';
import { BlockedStorageNotice } from '../components/storage';
import { Button, cn, FolioMarkIcon } from '../components/ui';
import { isBrowserStorageAvailable } from '../modules/storage';
import { APP_ROUTES } from './routePaths';
import {
  applyThemePreference,
  formatThemeLabel,
  loadStoredThemePreference,
  nextThemePreference,
  saveThemePreference,
  type ThemePreference,
} from './themePreference';

const NAV_ITEMS = [
  { to: APP_ROUTES.dashboard, label: 'Dashboard', end: true },
  { to: APP_ROUTES.create, label: 'Create', end: false },
  { to: APP_ROUTES.import, label: 'Import', end: false },
  { to: APP_ROUTES.editor, label: 'Editor', end: false },
  { to: APP_ROUTES.templates, label: 'Templates', end: false },
  { to: APP_ROUTES.settings, label: 'Settings', end: false },
] as const;

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const appUpdate = useAppUpdate();
  const [theme, setTheme] = useState<ThemePreference>(() => loadStoredThemePreference());
  const storageBlocked = !isBrowserStorageAvailable();
  const location = useLocation();
  const lastPathnameRef = useRef(location.pathname);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');

  useEffect(() => {
    applyThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    if (location.pathname === lastPathnameRef.current) {
      return;
    }
    lastPathnameRef.current = location.pathname;

    const tryFocusHeading = (): boolean => {
      const main = document.getElementById('main-content');
      const heading = main?.querySelector<HTMLHeadingElement>('h1');
      if (!heading) {
        return false;
      }
      if (!heading.hasAttribute('tabindex')) {
        heading.setAttribute('tabindex', '-1');
      }
      heading.focus();
      const label = heading.textContent?.trim();
      setRouteAnnouncement(label ? `Navigated to ${label}` : 'Page updated');
      return true;
    };

    if (tryFocusHeading()) {
      return;
    }

    const main = document.getElementById('main-content');
    if (!main || typeof MutationObserver === 'undefined') {
      return;
    }

    const observer = new MutationObserver(() => {
      if (tryFocusHeading()) {
        observer.disconnect();
      }
    });
    observer.observe(main, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
    };
  }, [location.pathname]);

  function handleCycleTheme() {
    setTheme((prev) => {
      const next = nextThemePreference(prev);
      saveThemePreference(next);
      return next;
    });
  }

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
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-fg focus:no-underline"
      >
        Skip to main content
      </a>

      <AppUpdateBanner
        snapshot={appUpdate.snapshot}
        onApply={appUpdate.apply}
        onDismiss={appUpdate.dismiss}
      />

      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-14 w-full max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-2">
          <div className="flex items-center gap-3">
            <Link
              to={APP_ROUTES.dashboard}
              onClick={() => setMenuOpen(false)}
              className="inline-flex items-center gap-2 text-base font-medium text-text no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <FolioMarkIcon size={18} className="shrink-0 text-accent" />
              <span>ResumeForge</span>
            </Link>
            <span aria-hidden="true" className="text-border-strong">
              /
            </span>
            <span className="rf-folio">local-only</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              data-slot="theme-toggle"
              aria-label={`Theme: ${formatThemeLabel(theme)}. Switch theme`}
              onClick={handleCycleTheme}
            >
              Theme: {formatThemeLabel(theme)}
            </Button>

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
          </div>

          <nav
            id="primary-nav"
            aria-label="Primary"
            className={cn(
              'w-full flex-col gap-1 py-2 md:flex md:w-auto md:flex-row md:items-center md:gap-1 md:py-0',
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
                    'rf-interactive inline-flex h-8 items-center rounded-sm border px-3 text-sm font-medium no-underline',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                    isActive
                      ? 'border-border bg-accent-subtle text-accent'
                      : 'border-transparent text-text-secondary hover:bg-surface-muted hover:text-text',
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
        className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        {storageBlocked ? <BlockedStorageNotice /> : null}
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-slot="route-announcer"
          className="sr-only"
        >
          {routeAnnouncement}
        </div>
        <Outlet />
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-6 py-3 text-xs text-text-muted">
          <span>ResumeForge · Browser-local LaTeX resume workbench · AGPL-3.0-or-later</span>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="./LICENSE.txt"
              className="text-text-secondary underline-offset-4 hover:text-text hover:underline"
            >
              License
            </a>
            <a
              href="./NOTICE.txt"
              className="text-text-secondary underline-offset-4 hover:text-text hover:underline"
            >
              Notice &amp; Source Offer
            </a>
            <a
              href="./THIRD_PARTY_NOTICES.txt"
              className="text-text-secondary underline-offset-4 hover:text-text hover:underline"
            >
              Third-Party Notices
            </a>
            <span className="rf-folio">No cloud backend · No telemetry · Zero external fonts</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
