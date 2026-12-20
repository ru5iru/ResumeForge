import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { shellPrecachePlugin } from './tools/vite-shell-precache.mjs';

function resolveBuildVersionInfo(): { version: string; commit: string } {
  let version = '0.0.0';
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
      version?: string;
    };
    if (typeof pkg.version === 'string' && pkg.version.trim().length > 0) {
      version = pkg.version.trim();
    }
  } catch {
    // Fallback to 0.0.0 if unreadable
  }
  let commit = 'dev';
  try {
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (sha.length > 0) commit = sha;
  } catch {
    // Fallback when building outside a git checkout
  }
  return { version, commit };
}

const buildInfo = resolveBuildVersionInfo();

export default defineConfig({
  plugins: [react(), tailwindcss(), shellPrecachePlugin()],
  base: './',
  define: {
    __RF_APP_VERSION__: JSON.stringify(buildInfo.version),
    __RF_APP_COMMIT__: JSON.stringify(buildInfo.commit),
  },
});
