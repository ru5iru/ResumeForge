import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SW_PATH = path.join(REPO_ROOT, 'public', 'sw.js');

test('public/sw.js enforces versioned shell precache, offline navigation fallback, and same-origin GET-only policy', () => {
  assert.equal(fs.existsSync(SW_PATH), true, 'public/sw.js must exist');
  const source = fs.readFileSync(SW_PATH, 'utf8');

  assert.match(source, /resumeforge-shell-/);
  assert.match(source, /SHELL_PRECACHE_URLS/);
  assert.match(source, /request\.method\s*!==\s*'GET'/);
  assert.match(source, /requestUrl\.origin\s*!==\s*self\.location\.origin/);
  assert.match(source, /request\.mode\s*===\s*'navigate'/);
  assert.match(source, /cache\.match\('\.\/index\.html'\)/);
  assert.equal(/https?:\/\//i.test(source), false, 'sw.js must not contain external URLs');
  assert.match(
    source,
    /RESUMEFORGE_ACTIVATE_UPDATE/,
    'sw.js must gate skipWaiting behind explicit RESUMEFORGE_ACTIVATE_UPDATE message (RF-141)',
  );
  // Ensure install handler does NOT call skipWaiting unconditionally
  const installBlock = source.slice(
    source.indexOf("addEventListener('install'"),
    source.indexOf("addEventListener('message'"),
  );
  assert.equal(
    /skipWaiting\s*\(/i.test(installBlock),
    false,
    'install listener must not call skipWaiting() automatically',
  );
});
