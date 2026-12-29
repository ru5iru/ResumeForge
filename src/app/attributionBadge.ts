/**
 * The "Built by RR." attribution badge (RF-336). Loaded as its own chunk after first paint, so it
 * stays out of the entry bundle. It makes no network request; the link only opens on click.
 * The badge always uses the opposite colour theme to the app so it stands apart from the page.
 */

import { appIsDark } from './attributionBadgeConfig';
import '../vendor/rr-badge.js';

function applyOppositeTheme(badge: Element): void {
  const dark = appIsDark();
  badge.classList.remove('auto', 'dark', 'light');
  badge.classList.add(dark ? 'light' : 'dark');
}

export function mountAttributionBadge(): void {
  const host = document.getElementById('rr-badge-host');
  if (!host) return;
  const root = host.shadowRoot;
  // The visible text is the accessible name (WCAG 2.5.3 label in name), so drop the fixed label.
  root?.querySelector('.link')?.removeAttribute('aria-label');
  // Put the badge in a landmark so every page region is inside one (axe "region").
  if (host.parentElement === document.body) {
    const aside = document.createElement('aside');
    aside.setAttribute('aria-label', 'Attribution');
    document.body.appendChild(aside);
    aside.appendChild(host);
  }
  const badge = root?.querySelector('.badge');
  if (!badge) return;
  const sync = () => applyOppositeTheme(badge);
  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sync);
  sync();
}
