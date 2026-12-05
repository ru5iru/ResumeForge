import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

const HEX_SHA256 = /^[0-9a-f]{64}$/;
const HEX_GIT_SHA = /^[0-9a-f]{40}$/;

function validateBusyTexManifest(manifest, gitignoreText) {
  assert.equal(manifest.schemaVersion, 1, 'schemaVersion must be 1');
  assert.equal(manifest.candidate, 'busytex', 'candidate must be busytex');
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
  assert.equal(
    manifest.license?.approvalRef,
    'docs/adr/0004-compiler-licensing.md',
    'license approvalRef required',
  );

  assert.equal(manifest.runtimePolicy?.allowRemoteCdn, false, 'allowRemoteCdn must be false');
  assert.deepEqual(manifest.runtimePolicy?.runtimeCdnUrls, [], 'runtimeCdnUrls must be empty');
  assert.equal(manifest.runtimePolicy?.allowShellEscape, false, 'allowShellEscape must be false');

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

    assert(
      typeof file.url === 'string' &&
        file.url.startsWith('https://github.com/TeXlyre/texlyre-busytex-build/releases/download/'),
      `${file.path}: URL must point to official TeXlyre/texlyre-busytex-build GitHub release`,
    );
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
  }

  assert(
    gitignoreText.includes('experiments/compiler/*/vendor/'),
    '.gitignore must ignore local-only vendor binaries under experiments/compiler/*/vendor/',
  );
}

test('BusyTeX manifest pins exact revisions, SHA-256, license approval, and disables CDN and shell escape', () => {
  const manifest = JSON.parse(read('experiments/compiler/busytex/manifest.json'));
  const gitignore = read('.gitignore');
  assert.doesNotThrow(() => validateBusyTexManifest(manifest, gitignore));
});

test('BusyTeX manifest validator rejects shell escape, CDN URLs, invalid SHA-256, untrusted URLs, and path traversal', () => {
  const manifest = JSON.parse(read('experiments/compiler/busytex/manifest.json'));
  const gitignore = read('.gitignore');

  const shellEscapeOn = structuredClone(manifest);
  shellEscapeOn.runtimePolicy.allowShellEscape = true;
  assert.throws(() => validateBusyTexManifest(shellEscapeOn, gitignore), /allowShellEscape/);

  const badCdn = structuredClone(manifest);
  badCdn.runtimePolicy.runtimeCdnUrls = ['https://cdn.example.invalid/busytex.wasm'];
  assert.throws(() => validateBusyTexManifest(badCdn, gitignore), /runtimeCdnUrls/);

  const badSha = structuredClone(manifest);
  badSha.files[0].sha256 = 'bad';
  assert.throws(() => validateBusyTexManifest(badSha, gitignore), /sha256/);

  const badUrl = structuredClone(manifest);
  badUrl.files[0].url = 'https://evil.example.invalid/busytex.wasm';
  assert.throws(() => validateBusyTexManifest(badUrl, gitignore), /official TeXlyre/);

  const traversal = structuredClone(manifest);
  traversal.files[0].path = 'vendor/../escape.wasm';
  assert.throws(() => validateBusyTexManifest(traversal, gitignore), /path traversal/);
});
