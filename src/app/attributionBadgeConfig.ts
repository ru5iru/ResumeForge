/** Evaluated before the vendored badge (import order), which reads this config once on load. */
export function appIsDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  if (chosen) return chosen === 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

// Everything else (name, link, position, dismissible) uses the badge's own defaults.
(window as unknown as { RRBadgeConfig: object }).RRBadgeConfig = {
  theme: appIsDark() ? 'light' : 'dark',
};
