import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolveBuildVersionInfo } from './tools/build-version-info.mjs';
import { shellPrecachePlugin } from './tools/vite-shell-precache.mjs';

const buildInfo = resolveBuildVersionInfo();

export default defineConfig({
  plugins: [react(), tailwindcss(), shellPrecachePlugin()],
  base: './',
  define: {
    __RF_APP_VERSION__: JSON.stringify(buildInfo.version),
    __RF_APP_COMMIT__: JSON.stringify(buildInfo.commit),
  },
});
