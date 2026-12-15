/**
 * Lightweight in-app unsaved-changes navigation guard registry (RF-231).
 * Works with both HashRouter (browser links + early popstate Back/Forward) and MemoryRouter tests.
 */

export interface UnsavedNavigationGuard {
  readonly hasUnsavedChanges: () => boolean;
  readonly flushSave: () => Promise<boolean>;
  readonly discardChanges: () => void;
}

type BlockedNavigationListener = (destinationRoute: string) => void;

let activeGuard: UnsavedNavigationGuard | null = null;
let blockedListener: BlockedNavigationListener | null = null;
let lastConfirmedHash = typeof window !== 'undefined' ? window.location.hash || '#/' : '#/';

if (typeof window !== 'undefined') {
  // Registered at module evaluation time so it precedes HashRouter's own popstate listener
  // on window (target-phase listeners fire in registration order).
  window.addEventListener('popstate', (event: PopStateEvent) => {
    const nextHash = window.location.hash || '#/';
    if (nextHash === lastConfirmedHash) {
      return;
    }
    if (!hasUnsavedEditorChanges()) {
      lastConfirmedHash = nextHash;
      return;
    }
    event.stopImmediatePropagation();
    const destinationRoute = nextHash.startsWith('#') ? nextHash.slice(1) || '/' : '/';
    window.history.pushState(null, '', lastConfirmedHash);
    blockedListener?.(destinationRoute);
  });
}

export function recordConfirmedHash(hash: string): void {
  lastConfirmedHash = hash || '#/';
}

export function registerBlockedNavigationListener(listener: BlockedNavigationListener): () => void {
  blockedListener = listener;
  return () => {
    if (blockedListener === listener) {
      blockedListener = null;
    }
  };
}

export function registerUnsavedNavigationGuard(guard: UnsavedNavigationGuard): () => void {
  activeGuard = guard;
  return () => {
    if (activeGuard === guard) {
      activeGuard = null;
    }
  };
}

export function getActiveUnsavedNavigationGuard(): UnsavedNavigationGuard | null {
  return activeGuard;
}

export function hasUnsavedEditorChanges(): boolean {
  return activeGuard ? activeGuard.hasUnsavedChanges() : false;
}
