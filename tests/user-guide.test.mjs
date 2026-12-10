import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const GUIDE_PATH = resolve(process.cwd(), 'docs/USER_GUIDE.md');

test('RF-152: end-user guide covers install, editor modes, backup, offline, limitations, and no developer tools', () => {
  const content = readFileSync(GUIDE_PATH, 'utf8');

  assert.match(content, /Installing ResumeForge/i, 'must document installation');
  assert.match(content, /Chrome.*Edge/i, 'must cover Chrome/Edge PWA install');
  assert.match(content, /Firefox/i, 'must cover Firefox browser mode');
  assert.match(content, /Structured Mode/i, 'must document Structured editor mode');
  assert.match(content, /Custom LaTeX Mode/i, 'must document Custom LaTeX editor mode');
  assert.match(content, /divergence guard/i, 'must explain custom-source divergence protection');
  assert.match(content, /Export Full Backup/i, 'must document full JSON backup');
  assert.match(content, /Restore from Backup/i, 'must document backup restore');
  assert.match(content, /unencrypted plaintext/i, 'must warn that backups are plaintext');
  assert.match(content, /Offline Ready/i, 'must document offline workflow');
  assert.match(content, /Known Limitations/i, 'must document known limitations');
  assert.match(
    content,
    /do \*\*not\*\* need developer tools/i,
    'must confirm fresh users need no developer tools',
  );
});
