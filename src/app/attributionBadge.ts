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

// Windows High Contrast: use system colours so text and border stay readable whatever the badge theme.
const FORCED_COLOURS_CSS =
  '@media (forced-colors:active){.badge{background:Canvas;color:CanvasText;border:1px solid}}';

export function mountAttributionBadge(): void {
  const host = document.getElementById('rr-badge-host');
  if (!host) return;
  const root = host.shadowRoot;
  // The visible text is the accessible name (WCAG 2.5.3 label in name), so drop the fixed label.
  root?.querySelector('.link')?.removeAttribute('aria-label');
  // Make the badge a landmark so every page region is inside one (axe "region").
  host.setAttribute('role', 'complementary');
  const badge = root?.querySelector('.badge');
  if (!badge || !root) return;
  root.append(Object.assign(document.createElement('style'), { textContent: FORCED_COLOURS_CSS }));
  const sync = () => applyOppositeTheme(badge);
  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sync);
  sync();
}
