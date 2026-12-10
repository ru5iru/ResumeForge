import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const RUNBOOK_PATH = resolve(process.cwd(), 'docs/DEPLOYMENT_RUNBOOK.md');

test('RF-153: deployment runbook covers static HTTPS, CSP, cache headers, preview verification, and rollback', () => {
  const content = readFileSync(RUNBOOK_PATH, 'utf8');

  assert.match(content, /Static HTTPS Hosting Requirements/i, 'must document static HTTPS');
  assert.match(content, /Content-Security-Policy:/i, 'must include exact CSP header');
  assert.match(content, /connect-src 'self'/i, 'must enforce connect-src self');
  assert.match(content, /frame-ancestors 'none'/i, 'must enforce frame-ancestors none');
  assert.match(content, /Cache Headers Policy/i, 'must document cache headers policy');
  assert.match(content, /no-cache, must-revalidate/i, 'must set no-cache on entry/sw files');
  assert.match(content, /immutable/i, 'must set immutable on hashed assets');
  assert.match(content, /vite preview/i, 'must document production preview verification');
  assert.match(content, /Rollback Procedure/i, 'must document rollback procedure');
  assert.match(
    content,
    /incompatible_future_db/i,
    'must document fail-closed schema safety on rollback',
  );
});
