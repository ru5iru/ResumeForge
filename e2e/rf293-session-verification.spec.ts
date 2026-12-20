import { expect, test } from '@playwright/test';

const MINI_TEX = [
  '\\documentclass[11pt,a4paper]{article}',
  '\\usepackage[T1]{fontenc}',
  '\\usepackage[utf8]{inputenc}',
  '\\usepackage{lmodern}',
  '\\pagestyle{empty}',
  '\\begin{document}',
  'RF-293 Session Verification Probe',
  '\\end{document}',
].join('\n');

test.describe('RF-293: Verify compiler files once per session', () => {
  test('skips full 125 MB re-hash on worker restart in the same session and records time saved', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');

    const metrics = await page.evaluate(async (tex) => {
      const {
        clearSessionVerifiedManifestHashes,
        createBusyTexCompilerAdapter,
        getSessionVerifiedManifestHash,
        wasLastWorkerInitRehashSkipped,
      } = await import('/src/modules/compiler/index.ts');

      clearSessionVerifiedManifestHashes();

      // 1. Cold worker init: verifies all 6 files (~127.69 MB)
      const first = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 90_000,
      });
      const t1Start = performance.now();
      await first.initialize();
      const firstInitMs = performance.now() - t1Start;
      const firstSkipped = wasLastWorkerInitRehashSkipped();
      const manifestHash = getSessionVerifiedManifestHash('/compiler/worker.js');
      const r1 = await first.compile({ jobId: 'rf293-1', source: tex, timeoutMs: 45_000 });
      first.dispose();

      // 2. Restarted worker in same session (simulates cancel/timeout restart): skips full re-hash
      const second = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 90_000,
      });
      const t2Start = performance.now();
      await second.initialize();
      const secondInitMs = performance.now() - t2Start;
      const secondSkipped = wasLastWorkerInitRehashSkipped();
      const r2 = await second.compile({ jobId: 'rf293-2', source: tex, timeoutMs: 45_000 });
      second.dispose();

      return {
        firstInitMs: Number(firstInitMs.toFixed(1)),
        secondInitMs: Number(secondInitMs.toFixed(1)),
        savedMs: Number((firstInitMs - secondInitMs).toFixed(1)),
        firstSkipped,
        secondSkipped,
        manifestHashLength: manifestHash?.length ?? 0,
        r1Status: r1.status,
        r2Status: r2.status,
      };
    }, MINI_TEX);

    console.log('RF293_METRICS:', JSON.stringify(metrics));

    expect(metrics.firstSkipped).toBe(false);
    expect(metrics.secondSkipped).toBe(true);
    expect(metrics.manifestHashLength).toBe(64);
    expect(metrics.r1Status).toBe('success');
    expect(metrics.r2Status).toBe('success');
  });

  test('still blocks compile on a tampered compiler file in a fresh session (RF-258 invariant)', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await page.route('**/compiler/busytex/busytex_pipeline.js', async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      await route.fulfill({ response, body: `${body}\n/* tampered */\n` });
    });

    await page.goto('/#/');
    const errorMessage = await page.evaluate(async () => {
      const { clearSessionVerifiedManifestHashes, createBusyTexCompilerAdapter } =
        await import('/src/modules/compiler/index.ts');
      clearSessionVerifiedManifestHashes();
      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });
      try {
        await adapter.initialize();
        return 'UNEXPECTED_SUCCESS';
      } catch (err) {
        return err instanceof Error ? err.message : String(err);
      } finally {
        adapter.dispose();
      }
    });

    expect(errorMessage).toMatch(/failed its integrity check/i);
  });
});
