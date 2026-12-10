import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PLAN_PATH = resolve(process.cwd(), 'docs/NATIVE_DISTRIBUTION_PLAN.md');

test('RF-159: native distribution plan documents signing, update policy, OS packaging, and explicit owner sign-off gate', () => {
  const content = readFileSync(PLAN_PATH, 'utf8');

  assert.match(content, /Authenticode/i, 'must document Windows Authenticode signing');
  assert.match(content, /notarization/i, 'must document macOS notarization requirement');
  assert.match(content, /SHA256SUMS/i, 'must require published SHA-256 checksums');
  assert.match(content, /No silent auto-updater/i, 'must document zero silent background updates');
  assert.match(content, /signtool verify/i, 'must document signature verification command');
  assert.match(
    content,
    /PENDING_OWNER_SIGN_OFF/,
    'must preserve explicit release owner sign-off gate',
  );
});
