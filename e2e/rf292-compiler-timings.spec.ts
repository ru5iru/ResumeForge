import { expect, test } from '@playwright/test';

interface AssetTiming {
  readonly path: string;
  readonly bytes: number;
  readonly downloadMs: number;
  readonly hashMs: number;
  readonly hashMatched: boolean;
}

interface ProfileMeasurement {
  readonly profile: string;
  readonly cpuRate: number;
  readonly totalBytes: number;
  readonly totalDownloadMs: number;
  readonly totalHashMs: number;
  readonly workerInitMs: number;
  readonly firstCompileMs: number;
  readonly warmCompileMs: number;
  readonly pdfBytes: number;
  readonly assets: readonly AssetTiming[];
}

const SAMPLE_RESUME_TEX = [
  '\\documentclass[11pt,a4paper]{article}',
  '\\usepackage[T1]{fontenc}',
  '\\usepackage[utf8]{inputenc}',
  '\\usepackage{lmodern}',
  '\\usepackage[margin=18mm]{geometry}',
  '\\pdfgentounicode=1',
  '\\setlength{\\parindent}{0pt}',
  '\\pagestyle{empty}',
  '\\begin{document}',
  '{\\LARGE\\bfseries Jordan Taylor}\\\\',
  'jordan.taylor@example.invalid | Portland, OR\\\\[6pt]',
  '\\textbf{Summary}\\\\',
  'Systems engineer focused on reliable offline web applications and deterministic document pipelines.\\\\[6pt]',
  '\\textbf{Experience}\\\\',
  '\\textbf{Staff Software Engineer} --- Northstar Systems (Jan 2022 -- Present)',
  '\\begin{itemize}',
  '  \\item Designed local-first browser storage and deterministic LaTeX export workflows.',
  '  \\item Reduced build and verification latency by 35\\% through automated regression fixtures.',
  '\\end{itemize}',
  '\\end{document}',
].join('\n');

async function measureProfile(
  page: import('@playwright/test').Page,
  profile: string,
  cpuRate: number,
): Promise<ProfileMeasurement> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    await page.goto('/#/');

    const result = await page.evaluate(
      async ({ profileName, rate, texSource }) => {
        const toHex = (buf: ArrayBuffer): string =>
          Array.from(new Uint8Array(buf))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');

        // 1. Measure per-asset download (cache: 'no-store' to avoid HTTP cache skew) and SHA-256 hash
        const manifestResp = await fetch('/compiler/busytex/manifest.json', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!manifestResp.ok) throw new Error(`Manifest fetch failed: ${manifestResp.status}`);
        const manifest = (await manifestResp.json()) as {
          assets: Array<{ path: string; bytes: number; sha256: string }>;
        };

        const assets: Array<{
          path: string;
          bytes: number;
          downloadMs: number;
          hashMs: number;
          hashMatched: boolean;
        }> = [];
        let totalBytes = 0;
        let totalDownloadMs = 0;
        let totalHashMs = 0;

        for (const entry of manifest.assets) {
          const dlStart = performance.now();
          const resp = await fetch(`/compiler/busytex/${entry.path}`, {
            credentials: 'same-origin',
            cache: 'no-store',
          });
          if (!resp.ok) throw new Error(`Asset fetch failed for ${entry.path}: ${resp.status}`);
          const buf = await resp.arrayBuffer();
          const dlMs = performance.now() - dlStart;

          const hashStart = performance.now();
          const digest = toHex(await crypto.subtle.digest('SHA-256', buf));
          const hMs = performance.now() - hashStart;

          const hashMatched = buf.byteLength === entry.bytes && digest === entry.sha256;
          assets.push({
            path: entry.path,
            bytes: buf.byteLength,
            downloadMs: Number(dlMs.toFixed(1)),
            hashMs: Number(hMs.toFixed(1)),
            hashMatched,
          });
          totalBytes += buf.byteLength;
          totalDownloadMs += dlMs;
          totalHashMs += hMs;
        }

        // 2. Measure real BusyTeX worker cold initialize + first compile + warm second compile
        const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
        const adapter = createBusyTexCompilerAdapter({
          workerUrl: '/compiler/worker.js',
          initTimeoutMs: 120_000,
        });

        try {
          const initStart = performance.now();
          await adapter.initialize();
          const workerInitMs = performance.now() - initStart;

          const c1Start = performance.now();
          const r1 = await adapter.compile({
            jobId: `rf292-cold-${rate}x`,
            source: texSource,
            timeoutMs: 90_000,
          });
          const firstCompileMs = performance.now() - c1Start;
          if (r1.status !== 'success') {
            throw new Error(`Cold compile failed (${r1.status}): ${r1.log.slice(-400)}`);
          }

          const c2Start = performance.now();
          const r2 = await adapter.compile({
            jobId: `rf292-warm-${rate}x`,
            source: texSource,
            timeoutMs: 90_000,
          });
          const warmCompileMs = performance.now() - c2Start;
          if (r2.status !== 'success') {
            throw new Error(`Warm compile failed (${r2.status}): ${r2.log.slice(-400)}`);
          }

          return {
            profile: profileName,
            cpuRate: rate,
            totalBytes,
            totalDownloadMs: Number(totalDownloadMs.toFixed(1)),
            totalHashMs: Number(totalHashMs.toFixed(1)),
            workerInitMs: Number(workerInitMs.toFixed(1)),
            firstCompileMs: Number(firstCompileMs.toFixed(1)),
            warmCompileMs: Number(warmCompileMs.toFixed(1)),
            pdfBytes: r1.pdf.byteLength,
            assets,
          };
        } finally {
          adapter.dispose();
        }
      },
      { profileName: profile, rate: cpuRate, texSource: SAMPLE_RESUME_TEX },
    );

    return result;
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
    await cdp.detach().catch(() => {});
  }
}

test.describe('RF-292: Real compiler download, SHA-256 hash, and first compile timings', () => {
  test('measures desktop (1x CPU) and CPU-throttled (4x CPU) compiler timings in Chromium', async ({
    browser,
  }) => {
    test.setTimeout(240_000);

    const desktopCtx = await browser.newContext();
    const desktopPage = await desktopCtx.newPage();
    let desktop: ProfileMeasurement;
    try {
      desktop = await measureProfile(desktopPage, 'desktop-1x', 1);
    } finally {
      await desktopCtx.close();
    }

    const throttledCtx = await browser.newContext();
    const throttledPage = await throttledCtx.newPage();
    let throttled: ProfileMeasurement;
    try {
      throttled = await measureProfile(throttledPage, 'cpu-throttled-4x', 4);
    } finally {
      await throttledCtx.close();
    }

    console.log('RF292_TIMINGS_JSON_START');
    console.log(JSON.stringify({ desktop, throttled }, null, 2));
    console.log('RF292_TIMINGS_JSON_END');

    for (const m of [desktop, throttled]) {
      expect(m.totalBytes).toBe(127_691_989);
      expect(m.assets.every((a) => a.hashMatched)).toBe(true);
      expect(m.totalDownloadMs).toBeGreaterThan(0);
      expect(m.totalHashMs).toBeGreaterThan(0);
      expect(m.workerInitMs).toBeGreaterThan(0);
      expect(m.firstCompileMs).toBeGreaterThan(0);
      expect(m.warmCompileMs).toBeGreaterThan(0);
      expect(m.pdfBytes).toBeGreaterThan(1000);
    }
  });
});
