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

// Attribution badge (bottom right), loaded after first paint as its own chunk.
window.addEventListener('load', () => {
  void import('./app/attributionBadge').then((m) => m.mountAttributionBadge());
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
