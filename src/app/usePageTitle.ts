import { useEffect } from 'react';

export const APP_TITLE_SUFFIX = 'ResumeForge';

/**
 * Formats a consistent, distinguishable browser tab title (`<part1> - <part2> - ResumeForge`)
 * for each route and open resume (RF-229).
 */
export function formatPageTitle(...parts: ReadonlyArray<string | null | undefined>): string {
  const cleaned = parts
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter((part) => part.length > 0);
  if (cleaned.length === 0) {
    return APP_TITLE_SUFFIX;
  }
  return [...cleaned, APP_TITLE_SUFFIX].join(' - ');
}

/**
 * Sets `document.title` for the active route or resume and updates whenever inputs change.
 */
export function usePageTitle(...parts: ReadonlyArray<string | null | undefined>): void {
  const formatted = formatPageTitle(...parts);
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = formatted;
    }
  }, [formatted]);
}
