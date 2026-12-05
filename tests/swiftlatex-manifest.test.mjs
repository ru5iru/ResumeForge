import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

const HEX_SHA256 = /^[0-9a-f]{64}$/;
const HEX_GIT_SHA = /^[0-9a-f]{40}$/;

function validateSwiftLatexManifest(manifest, gitignoreText) {
  assert.equal(manifest.schemaVersion, 1, 'schemaVersion must be 1');
  assert.equal(manifest.candidate, 'swiftlatex', 'candidate must be swiftlatex');
  assert.equal(manifest.localOnly, true, 'candidate manifest must be localOnly');
  assert(
    typeof manifest.version === 'string' && manifest.version.length > 0,
    'manifest version required',
  );
  assert.match(manifest.tagCommitSha, HEX_GIT_SHA, 'tagCommitSha must be a 40-char git SHA');
  assert.match(
    manifest.auditedDefaultBranchSha,
    HEX_GIT_SHA,
    'auditedDefaultBranchSha must be a 40-char git SHA',
  );

  assert.equal(manifest.runtimePolicy?.allowRemoteCdn, false, 'allowRemoteCdn must be false');
  assert.deepEqual(
    manifest.runtimePolicy?.runtimeCdnUrls,
    [],
    'runtimeCdnUrls must be empty (no unpinned CDN runtime URLs)',
  );
  assert.equal(
    manifest.runtimePolicy?.requiredTexliveEndpointMode,
    'same-origin-local-only',
    'requiredTexliveEndpointMode must enforce same-origin local endpoint',
  );

  assert(
    typeof manifest.archive?.url === 'string' &&
      manifest.archive.url.startsWith(
        'https://github.com/SwiftLaTeX/SwiftLaTeX/releases/download/',
      ),
    'archive URL must point to official SwiftLaTeX GitHub release',
  );
  assert(
    Number.isInteger(manifest.archive?.bytes) && manifest.archive.bytes > 0,
    'archive bytes must be positive',
  );
  assert.match(
    manifest.archive?.sha256 ?? '',
    HEX_SHA256,
    'archive sha256 must be 64-char lowercase hex',
  );

  assert(
    Array.isArray(manifest.files) && manifest.files.length > 0,
    'files array must be non-empty',
  );
  const seenPaths = new Set();
  for (const file of manifest.files) {
    assert(
      typeof file.path === 'string' && file.path.startsWith('vendor/'),
      `${file.path}: must reside under vendor/`,
    );
    assert(!file.path.includes('..'), `${file.path}: path traversal forbidden`);
    assert(!seenPaths.has(file.path), `${file.path}: duplicate manifest entry`);
    seenPaths.add(file.path);

    assert.equal(
      file.version,
      manifest.version,
      `${file.path}: version must match manifest version`,
    );
    assert(
      Number.isInteger(file.bytes) && file.bytes > 0,
      `${file.path}: bytes must be positive integer`,
    );
    assert.match(file.sha256 ?? '', HEX_SHA256, `${file.path}: missing or invalid sha256`);
    assert(
      typeof file.provenance === 'string' && file.provenance.includes(manifest.version),
      `${file.path}: provenance required`,
    );
    assert(
      typeof file.license === 'string' && file.license.length > 0,
      `${file.path}: license required`,
    );
    assert(!file.path.endsWith('.ttf'), `${file.path}: demo font files must not be pinned`);
  }

  assert(
    gitignoreText.includes('experiments/compiler/*/vendor/'),
    '.gitignore must ignore local-only vendor binaries under experiments/compiler/*/vendor/',
  );
}

test('SwiftLaTeX manifest pins exact version, SHA-256, provenance, and forbids CDN runtime URLs', () => {
  const manifest = JSON.parse(read('experiments/compiler/swiftlatex/manifest.json'));
  const gitignore = read('.gitignore');
  assert.doesNotThrow(() => validateSwiftLatexManifest(manifest, gitignore));
});

test('SwiftLaTeX manifest validator rejects missing SHA-256, CDN runtime URLs, missing provenance, and path traversal', () => {
  const manifest = JSON.parse(read('experiments/compiler/swiftlatex/manifest.json'));
  const gitignore = read('.gitignore');

  const badSha = structuredClone(manifest);
  badSha.files[0].sha256 = 'not-a-sha256';
  assert.throws(() => validateSwiftLatexManifest(badSha, gitignore), /sha256/);

  const badCdn = structuredClone(manifest);
  badCdn.runtimePolicy.runtimeCdnUrls = ['https://cdn.jsdelivr.net/npm/swiftlatex/'];
  assert.throws(() => validateSwiftLatexManifest(badCdn, gitignore), /runtimeCdnUrls/);

  const badRemoteFlag = structuredClone(manifest);
  badRemoteFlag.runtimePolicy.allowRemoteCdn = true;
  assert.throws(() => validateSwiftLatexManifest(badRemoteFlag, gitignore), /allowRemoteCdn/);

  const badProvenance = structuredClone(manifest);
  badProvenance.files[0].provenance = '';
  assert.throws(() => validateSwiftLatexManifest(badProvenance, gitignore), /provenance/);

  const traversal = structuredClone(manifest);
  traversal.files[0].path = 'vendor/../escape.wasm';
  assert.throws(() => validateSwiftLatexManifest(traversal, gitignore), /path traversal/);
});
