import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { registerShellServiceWorker } from './modules/offline';
import './app/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Production builds only: the dev server serves unhashed modules that a shell cache must not pin.
if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void registerShellServiceWorker();
  });
}
