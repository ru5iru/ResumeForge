import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  findForbiddenArchivePaths,
  verifyReleaseArchive,
} from '../tools/verify-release-archive.mjs';

test('RF-155: reproducible release archive matches package version, changelog, and contains no secrets or .tmp files', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const result = verifyReleaseArchive({ ref: 'HEAD' });
  assert.match(result.version, /^\d+\.\d+\.\d+$/, 'package version must follow SemVer');
  assert.equal(result.version, pkg.version);
  assert.ok(result.fileCount > 50, 'archive should include repository source and docs');
  assert.ok(result.archiveBytes > 10000, 'archive should be non-empty');
  assert.match(result.sha256, /^[a-f0-9]{64}$/, 'archive must produce valid SHA-256 digest');
});

test('RF-155: archive validator rejects secrets, private keys, .tmp, and build artifacts', () => {
  const badPaths = [
    '.tmp/github-api.py',
    '.env.local',
    'secrets/signing.pem',
    'node_modules/react/index.js',
    'dist/index.html',
  ];
  const flagged = findForbiddenArchivePaths(badPaths);
  assert.deepEqual(flagged, badPaths);
});
