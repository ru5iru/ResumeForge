import { describe, expect, it } from 'vitest';
import { computeSha256Hex, loadVerifiedCompilerAssets, type AssetFetchLike } from './assetLoader';

describe('loadVerifiedCompilerAssets (RF-100)', () => {
  it('loads and verifies all local assets matching exact byte size and SHA-256 digest', async () => {
    const wasmBytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    const jsBytes = new TextEncoder().encode('/* busytex-local */');
    const wasmHash = await computeSha256Hex(wasmBytes);
    const jsHash = await computeSha256Hex(jsBytes);

    const manifest = {
      schemaVersion: 1 as const,
      engine: 'busytex' as const,
      version: 'build_wasm_2026_1',
      baseUrl: '/compiler/busytex',
      assets: [
        { path: 'busytex.wasm', bytes: wasmBytes.byteLength, sha256: wasmHash },
        { path: 'busytex.js', bytes: jsBytes.byteLength, sha256: jsHash },
      ],
    };

    const files = new Map<string, Uint8Array>([
      ['/compiler/busytex/busytex.wasm', wasmBytes],
      ['/compiler/busytex/busytex.js', jsBytes],
    ]);

    const mockFetch: AssetFetchLike = async (url) => {
      const data = files.get(url);
      if (!data) {
        return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => data.slice().buffer,
      };
    };

    const result = await loadVerifiedCompilerAssets(manifest, mockFetch);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.assets.get('busytex.wasm')).toEqual(wasmBytes);
    expect(result.assets.get('busytex.js')).toEqual(jsBytes);
  });

  it('fails closed on corrupted bytes, missing assets, or remote baseUrl with zero remote fallback', async () => {
    const validBytes = new TextEncoder().encode('good-bytes');
    const validHash = await computeSha256Hex(validBytes);
    const corruptedBytes = new TextEncoder().encode('evil-bytes');

    // 1. Remote CDN baseUrl rejected at manifest validation
    const remoteResult = await loadVerifiedCompilerAssets({
      schemaVersion: 1,
      engine: 'busytex',
      version: '1.0.0',
      baseUrl: 'https://cdn.example.invalid/busytex',
      assets: [{ path: 'busytex.wasm', bytes: validBytes.byteLength, sha256: validHash }],
    });
    expect(remoteResult.ok).toBe(false);
    if (!remoteResult.ok) {
      expect(remoteResult.error.code).toBe('INVALID_MANIFEST');
    }

    // 2. Missing asset (404) fails closed
    const missingResult = await loadVerifiedCompilerAssets(
      {
        schemaVersion: 1,
        engine: 'busytex',
        version: '1.0.0',
        baseUrl: '/compiler/busytex',
        assets: [{ path: 'busytex.wasm', bytes: validBytes.byteLength, sha256: validHash }],
      },
      async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }),
    );
    expect(missingResult.ok).toBe(false);
    if (!missingResult.ok) {
      expect(missingResult.error.code).toBe('ASSET_MISSING');
    }

    // 3. Corrupted bytes (same length, wrong SHA-256) fails closed
    const corruptedResult = await loadVerifiedCompilerAssets(
      {
        schemaVersion: 1,
        engine: 'busytex',
        version: '1.0.0',
        baseUrl: '/compiler/busytex',
        assets: [{ path: 'busytex.wasm', bytes: validBytes.byteLength, sha256: validHash }],
      },
      async () => ({
        ok: true,
        status: 200,
        arrayBuffer: async () => corruptedBytes.slice().buffer,
      }),
    );
    expect(corruptedResult.ok).toBe(false);
    if (!corruptedResult.ok) {
      expect(corruptedResult.error.code).toBe('ASSET_INTEGRITY_MISMATCH');
    }
  });
});
