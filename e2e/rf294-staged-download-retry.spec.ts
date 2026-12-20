import { expect, test } from '@playwright/test';

test.describe('RF-294: Byte progress and staged compiler cache retry', () => {
  test('keeps verified files in staging on mid-download failure, never half-promotes live cache, and retries only missing files', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/#/');

    const result = await page.evaluate(async () => {
      const {
        COMPILER_CACHE_NAME_PREFIX,
        COMPILER_STAGING_CACHE_PREFIX,
        precacheVerifiedCompilerAssets,
      } = await import('/src/modules/offline/index.ts');
      const { computeSha256Hex } = await import('/src/modules/compiler/index.ts');

      // Clean any prior test caches
      for (const key of await caches.keys()) {
        if (
          key.startsWith(COMPILER_CACHE_NAME_PREFIX) ||
          key.startsWith(COMPILER_STAGING_CACHE_PREFIX)
        ) {
          await caches.delete(key);
        }
      }

      // Use real small compiler assets from /compiler/busytex/manifest.json for fast real-CacheStorage E2E
      const manifestResp = await fetch('/compiler/busytex/manifest.json', { cache: 'no-store' });
      const raw = (await manifestResp.json()) as {
        version: string;
        assets: Array<{ path: string; bytes: number; sha256: string }>;
      };
      const smallAssets = raw.assets.filter((a) => a.bytes < 500_000);
      // Sanity: ensure at least 3 small real assets (busytex.js, busytex_pipeline.js, versions.txt)
      const subsetManifest = {
        schemaVersion: 1,
        engine: 'busytex',
        version: `rf294-e2e-${raw.version}`,
        baseUrl: '/compiler/busytex',
        assets: smallAssets,
      };

      const failTarget = smallAssets[smallAssets.length - 1]!.path;
      const attempt1Fetches: string[] = [];
      let sawByteProgress = false;

      const attempt1 = await precacheVerifiedCompilerAssets(subsetManifest, {
        caches,
        onProgress: (p) => {
          if ((p.downloadedBytes ?? 0) > 0 && (p.totalBytes ?? 0) > 0) {
            sawByteProgress = true;
          }
        },
        fetchFn: async (url, init) => {
          attempt1Fetches.push(url);
          if (url.endsWith(`/${failTarget}`)) {
            return new Response('', { status: 503 });
          }
          return fetch(url, init);
        },
      });

      const keysAfterFail = await caches.keys();
      const liveAfterFail = keysAfterFail.filter((k) => k.startsWith(COMPILER_CACHE_NAME_PREFIX));
      const stagingAfterFail = keysAfterFail.filter((k) =>
        k.startsWith(COMPILER_STAGING_CACHE_PREFIX),
      );

      // Attempt 2: retry should fetch ONLY the previously failed asset
      const attempt2Fetches: string[] = [];
      const attempt2 = await precacheVerifiedCompilerAssets(subsetManifest, {
        caches,
        fetchFn: async (url, init) => {
          attempt2Fetches.push(url);
          return fetch(url, init);
        },
      });

      const keysAfterRetry = await caches.keys();
      const liveAfterRetry = keysAfterRetry.filter((k) => k.startsWith(COMPILER_CACHE_NAME_PREFIX));
      const stagingAfterRetry = keysAfterRetry.filter((k) =>
        k.startsWith(COMPILER_STAGING_CACHE_PREFIX),
      );

      // Verify promoted file integrity in real browser CacheStorage
      let verifiedPromoted = 0;
      if (liveAfterRetry[0]) {
        const liveCache = await caches.open(liveAfterRetry[0]);
        for (const a of smallAssets) {
          const hit = await liveCache.match(`/compiler/busytex/${a.path}`);
          if (hit) {
            const bytes = new Uint8Array(await hit.arrayBuffer());
            if (bytes.byteLength === a.bytes && (await computeSha256Hex(bytes)) === a.sha256) {
              verifiedPromoted += 1;
            }
          }
        }
      }

      // Clean up test caches
      for (const k of [...liveAfterRetry, ...stagingAfterRetry]) {
        await caches.delete(k);
      }

      return {
        smallCount: smallAssets.length,
        failTarget,
        attempt1Ok: attempt1.ok,
        attempt1Fetches,
        sawByteProgress,
        liveAfterFailCount: liveAfterFail.length,
        stagingAfterFailCount: stagingAfterFail.length,
        attempt2Ok: attempt2.ok,
        attempt2Fetches,
        liveAfterRetryCount: liveAfterRetry.length,
        stagingAfterRetryCount: stagingAfterRetry.length,
        verifiedPromoted,
      };
    });

    expect(result.smallCount).toBeGreaterThanOrEqual(3);
    expect(result.attempt1Ok).toBe(false);
    expect(result.sawByteProgress).toBe(true);
    expect(result.liveAfterFailCount).toBe(0);
    expect(result.stagingAfterFailCount).toBe(1);
    expect(result.attempt2Ok).toBe(true);
    expect(result.attempt2Fetches).toEqual([`/compiler/busytex/${result.failTarget}`]);
    expect(result.liveAfterRetryCount).toBe(1);
    expect(result.stagingAfterRetryCount).toBe(0);
    expect(result.verifiedPromoted).toBe(result.smallCount);
  });
});
