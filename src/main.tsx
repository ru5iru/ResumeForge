import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './app/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Attribution badge (bottom right). A separate chunk loaded after first paint, so it stays out of the
// entry bundle; it makes no network request and only links out when clicked.
window.addEventListener('load', () => {
  (window as unknown as { RRBadgeConfig: object }).RRBadgeConfig = {
    name: 'RR.',
    text: 'Built by',
    url: 'https://rusiru.cc',
    position: 'bottom-right',
    theme: 'auto',
    dismissible: true,
    rememberDismissal: false,
  };
  void import('./vendor/rr-badge.js').then(() => {
    // Put the badge in a landmark so every page region is inside one (axe "region").
    const host = document.getElementById('rr-badge-host');
    // The visible text is the accessible name (WCAG 2.5.3 label in name), so drop the fixed label.
    host?.shadowRoot?.querySelector('.link')?.removeAttribute('aria-label');
    if (host && host.parentElement === document.body) {
      const aside = document.createElement('aside');
      aside.setAttribute('aria-label', 'Attribution');
      document.body.appendChild(aside);
      aside.appendChild(host);
    }
  });
});

// Production builds only: the dev server serves unhashed modules that a shell cache must not pin.
if (import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    // Loaded here, not at startup, so the offline module stays out of the entry chunk (RF-308).
    const {
      checkForAppUpdate,
      mayDownloadCompilerUnprompted,
      registerShellServiceWorker,
      startOfflineSetup,
      watchForAppUpdates,
    } = await import('./modules/offline');
    void registerShellServiceWorker().then((registration) => {
      // Cache and verify the compiler only once the shell worker is registered (RF-204).
      if (registration.ok) {
        // Never fetch the large compiler unasked on a first visit (RF-251).
        void mayDownloadCompilerUnprompted().then((allowed) => {
          if (allowed) void startOfflineSetup();
        });
        // Offer new deployments without interrupting work (RF-205).
        watchForAppUpdates(registration.registration);
        const check = () => checkForAppUpdate(registration.registration);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
        window.setInterval(check, 60 * 60 * 1000);
      }
    });
  });
}
