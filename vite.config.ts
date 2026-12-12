import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { shellPrecachePlugin } from './tools/vite-shell-precache.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), shellPrecachePlugin()],
  base: './',
});
