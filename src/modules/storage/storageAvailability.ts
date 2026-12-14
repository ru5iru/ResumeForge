/**
 * Checks whether browser local storage (IndexedDB) is present and usable in this environment.
 * Returns `false` in private windows or hardened browser configurations where `indexedDB`
 * is removed or disabled.
 */
export function isBrowserStorageAvailable(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const idb = (window as { indexedDB?: unknown }).indexedDB;
    return idb !== undefined && idb !== null;
  } catch {
    return false;
  }
}
