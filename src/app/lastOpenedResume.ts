export const LAST_OPENED_RESUME_STORAGE_KEY = 'resumeforge:last-opened-resume-id';

export function saveLastOpenedResumeId(resumeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(LAST_OPENED_RESUME_STORAGE_KEY, resumeId);
  } catch {
    // Ignore storage access errors in restricted privacy contexts.
  }
}

export function loadLastOpenedResumeId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.sessionStorage.getItem(LAST_OPENED_RESUME_STORAGE_KEY);
    return value && value.trim().length > 0 ? value.trim() : null;
  } catch {
    return null;
  }
}

export function clearLastOpenedResumeId(matchingId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (matchingId !== undefined) {
      const current = window.sessionStorage.getItem(LAST_OPENED_RESUME_STORAGE_KEY);
      if (current !== matchingId) {
        return;
      }
    }
    window.sessionStorage.removeItem(LAST_OPENED_RESUME_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted privacy contexts.
  }
}
