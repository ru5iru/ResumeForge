import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  computeSha256,
  stageBusytexAssets,
  verifyAssetBuffer,
} from '../tools/stage-busytex-assets.mjs';

const REPO_ROOT = resolve(import.meta.dirname, '..');

test('RF-198: verifyAssetBuffer passes valid hash and fails on SHA-256 or byte-length mismatch', () => {
  const payload = Buffer.from('synthetic-busytex-wasm-bytes');
  const sha = computeSha256(payload);

  assert.doesNotThrow(() => verifyAssetBuffer(payload, payload.length, sha, 'busytex.wasm'));
  assert.throws(
    () => verifyAssetBuffer(payload, payload.length, '0'.repeat(64), 'busytex.wasm'),
    /SHA-256 mismatch/,
  );
  assert.throws(
    () => verifyAssetBuffer(payload, payload.length + 1, sha, 'busytex.wasm'),
    /expected \d+ bytes/,
  );
});

test('RF-198: stageBusytexAssets verifies hashes, excludes upstream busytex_worker.js, and rejects tampered assets', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rf198-stage-'));
  try {
    const wasmBytes = Buffer.from('fake-wasm-binary');
    const workerBytes = Buffer.from('upstream-worker');
    const manifestPath = join(dir, 'manifest.json');
    const vendorDir = join(dir, 'vendor');
    const stageDir = join(dir, 'stage');

    writeFileSync(
      manifestPath,
      JSON.stringify({
        version: 'test-v1',
        texDistribution: 'TeX Live Test',
        files: [
          {
            path: 'vendor/busytex.wasm',
            url: 'https://example.invalid/busytex.wasm',
            bytes: wasmBytes.length,
            sha256: computeSha256(wasmBytes),
          },
          {
            path: 'vendor/busytex_worker.js',
            url: 'https://example.invalid/busytex_worker.js',
            bytes: workerBytes.length,
            sha256: computeSha256(workerBytes),
          },
        ],
      }),
    );

    const mockFetch = async (url) => {
      const buf = url.endsWith('busytex.wasm') ? wasmBytes : workerBytes;
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      };
    };

    const result = await stageBusytexAssets({
      manifestPath,
      vendorDir,
      stageDir,
      fetchFn: mockFetch,
    });

    assert.equal(result.stagedCount, 1, 'upstream busytex_worker.js must be excluded');
    const runtimeManifest = JSON.parse(readFileSync(join(stageDir, 'manifest.json'), 'utf8'));
    assert.equal(runtimeManifest.assets.length, 1);
    assert.equal(runtimeManifest.assets[0].path, 'busytex.wasm');

    // Tamper with cached vendor file -> must fail SHA-256 verification
    writeFileSync(join(vendorDir, 'busytex.wasm'), Buffer.from('tampered-binary!'));
    await assert.rejects(
      () => stageBusytexAssets({ manifestPath, vendorDir, stageDir, verifyOnly: true }),
      /SHA-256 mismatch/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('RF-198: hardened public/compiler/worker.js disables shell escape, disables remote endpoint, and has no external URLs', () => {
  const workerSrc = readFileSync(join(REPO_ROOT, 'public/compiler/worker.js'), 'utf8');
  assert.doesNotMatch(workerSrc, /https?:\/\//i, 'worker must not contain external URLs');
  assert.doesNotMatch(
    workerSrc,
    /load_shell_handler_script/i,
    'worker must not load upstream shell-escape handler',
  );
  assert.match(workerSrc, /false,\s*\/\/\s*shell_escape strictly disabled/);
  assert.match(workerSrc, /null,\s*\/\/\s*remote_endpoint disabled/);

  const ci = readFileSync(join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8');
  assert.match(ci, /npm run stage:compiler/);
});
