const STORAGE_KEY_PREFIX = 'resumeforge.dismissedSuggestions.v1.';

function getStorageKey(resumeId: string): string {
  return `${STORAGE_KEY_PREFIX}${resumeId}`;
}

export function loadDismissedSuggestionIds(resumeId: string): readonly string[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(resumeId));
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}

export function saveDismissedSuggestionIds(
  resumeId: string,
  ids: readonly string[],
): readonly string[] {
  const unique = [...new Set(ids)];
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (unique.length === 0) {
        window.localStorage.removeItem(getStorageKey(resumeId));
      } else {
        window.localStorage.setItem(getStorageKey(resumeId), JSON.stringify(unique));
      }
    } catch {
      // Best-effort local persistence; ignore quota/private-mode errors
    }
  }
  return unique;
}

export function dismissSuggestionId(resumeId: string, suggestionId: string): readonly string[] {
  const current = loadDismissedSuggestionIds(resumeId);
  if (current.includes(suggestionId)) {
    return current;
  }
  return saveDismissedSuggestionIds(resumeId, [...current, suggestionId]);
}

export function restoreDismissedSuggestions(resumeId: string): void {
  saveDismissedSuggestionIds(resumeId, []);
}
