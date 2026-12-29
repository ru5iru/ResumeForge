/** Evaluated before the vendored badge (import order), which reads this config once on load. */
export function appIsDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'dark') return true;
  if (chosen === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

(window as unknown as { RRBadgeConfig: object }).RRBadgeConfig = {
  name: 'RR.',
  text: 'Built by',
  url: 'https://rusiru.cc',
  position: 'bottom-right',
  theme: appIsDark() ? 'light' : 'dark',
  dismissible: true,
  rememberDismissal: false,
};
