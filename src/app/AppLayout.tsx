import { lazy, useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { BlockedStorageNotice } from '../components/storage';
import { Button, cn, Dialog, FolioMarkIcon } from '../components/ui';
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
import {
  getActiveUnsavedNavigationGuard,
  hasUnsavedEditorChanges,
  recordConfirmedHash,
  registerBlockedNavigationListener,
} from './unsavedNavigationGuard';
import { useUnsavedInputMessage } from '../components/editor/unsavedInput';
import { OptionalRegion } from './OptionalRegion';

// The update banner subscribes to the offline module, which loads after first paint (RF-308).
const AppUpdateRegion = lazy(() =>
  import('../components/offline/AppUpdateRegion').then((m) => ({ default: m.AppUpdateRegion })),
);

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
  const [theme, setTheme] = useState<ThemePreference>(() => loadStoredThemePreference());
  const storageBlocked = !isBrowserStorageAvailable();
  const location = useLocation();
  const navigate = useNavigate();
  const lastPathnameRef = useRef(location.pathname);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');
  const [pendingNav, setPendingNav] = useState<{ readonly to: string } | null>(null);
  const [savingBeforeLeave, setSavingBeforeLeave] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      recordConfirmedHash(window.location.hash || '#/');
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleCaptureClick = (event: globalThis.MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) {
        return;
      }
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) {
        return;
      }
      const href = anchor.getAttribute('href') ?? '';
      if (!href.startsWith('#/')) {
        return;
      }
      const currentHash = window.location.hash || '#/';
      if (href === currentHash || !hasUnsavedEditorChanges()) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setLeaveError(null);
      setPendingNav({ to: href.slice(1) });
    };

    const detachPopStateListener = registerBlockedNavigationListener((destinationRoute) => {
      setLeaveError(null);
      setPendingNav({ to: destinationRoute });
    });

    document.addEventListener('click', handleCaptureClick, true);
    return () => {
      document.removeEventListener('click', handleCaptureClick, true);
      detachPopStateListener();
    };
  }, []);

  const unsavedInput = useUnsavedInputMessage();

  async function handleSaveAndLeave() {
    if (!pendingNav || savingBeforeLeave) {
      return;
    }
    const guard = getActiveUnsavedNavigationGuard();
    setSavingBeforeLeave(true);
    setLeaveError(null);
    const saved = guard ? await guard.flushSave() : true;
    setSavingBeforeLeave(false);
    if (!saved) {
      setLeaveError(
        'Could not save your latest changes. Stay to fix any errors, or choose Leave without saving.',
      );
      return;
    }
    const destination = pendingNav.to;
    setPendingNav(null);
    void navigate(destination);
  }

  function handleLeaveWithoutSaving() {
    if (!pendingNav || savingBeforeLeave) {
      return;
    }
    getActiveUnsavedNavigationGuard()?.discardChanges();
    const destination = pendingNav.to;
    setPendingNav(null);
    setLeaveError(null);
    void navigate(destination);
  }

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

      <OptionalRegion>
        <AppUpdateRegion />
      </OptionalRegion>

      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-13 w-full max-w-[1440px] min-[1800px]:max-w-[2240px] min-[1800px]:px-10 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-1.5 sm:px-6">
          <div className="flex shrink-0 items-center gap-3">
            <Link
              to={APP_ROUTES.dashboard}
              onClick={() => setMenuOpen(false)}
              className="inline-flex items-center gap-2 text-base font-medium text-text no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <FolioMarkIcon size={18} className="shrink-0 text-accent" />
              <span>ResumeForge</span>
            </Link>
            <span aria-hidden="true" className="hidden h-4 w-px bg-border md:block" />
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2 md:order-3">
            <span className="rf-folio hidden items-center gap-1.5 lg:inline-flex">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
              local-only
            </span>
            <Button
              variant="secondary"
              size="sm"
              data-slot="theme-toggle"
              aria-label={`Theme: ${formatThemeLabel(theme)}. Switch theme`}
              onClick={handleCycleTheme}
            >
              <span className="hidden sm:inline">Theme:&nbsp;</span>
              {formatThemeLabel(theme)}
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
              'order-3 w-full flex-col gap-1 border-t border-border pt-2 pb-1 md:order-2 md:flex md:w-auto md:flex-row md:items-center md:gap-1 md:border-0 md:py-0',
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
                    'rf-interactive inline-flex h-8 items-center rounded-sm border px-2.5 text-sm font-medium no-underline',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                    isActive
                      ? 'border-accent-border bg-accent-subtle text-accent shadow-sm'
                      : 'border-transparent text-text-secondary hover:bg-hover-surface hover:text-text',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-slot="route-announcer"
        className="sr-only"
      >
        {routeAnnouncement}
      </div>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1440px] min-[1800px]:max-w-[2240px] min-[1800px]:px-10 flex-1 px-4 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring sm:px-6 sm:py-5"
      >
        {storageBlocked ? <BlockedStorageNotice /> : null}
        <Outlet />
      </main>

      <Dialog
        open={pendingNav !== null}
        title="You have unsaved changes"
        description={
          (pendingNav && unsavedInput) || 'Your latest edits have not finished saving locally yet.'
        }
        onClose={() => {
          if (!savingBeforeLeave) {
            setPendingNav(null);
            setLeaveError(null);
          }
        }}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              disabled={savingBeforeLeave}
              onClick={() => {
                setPendingNav(null);
                setLeaveError(null);
              }}
            >
              Stay
            </Button>
            <Button
              variant="secondary"
              disabled={savingBeforeLeave}
              onClick={handleLeaveWithoutSaving}
            >
              Leave without saving
            </Button>
            {unsavedInput ? null : (
              <Button
                variant="primary"
                loading={savingBeforeLeave}
                onClick={() => void handleSaveAndLeave()}
              >
                Save and leave
              </Button>
            )}
          </div>
        }
      >
        <p className="m-0 text-sm text-text-secondary">
          {unsavedInput
            ? 'Stay to fix it, or leave without saving what you typed.'
            : 'Save your changes before leaving, stay to keep editing, or leave without saving your latest typing.'}
        </p>
        {leaveError ? (
          <p
            role="alert"
            className="mt-3 mb-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger"
          >
            {leaveError}
          </p>
        ) : null}
      </Dialog>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex w-full max-w-[1440px] min-[1800px]:max-w-[2240px] min-[1800px]:px-10 flex-wrap items-center justify-between gap-2 px-6 py-3 text-xs text-text-muted">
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
