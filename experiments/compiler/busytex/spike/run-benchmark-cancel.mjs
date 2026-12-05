import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractTextFromPdfBytes, verifyExtractedText } from './run-spike.mjs';

const spikeDir = dirname(fileURLToPath(import.meta.url));
const busytexDir = resolve(spikeDir, '..');
const vendorDir = join(busytexDir, 'vendor');
const repoRoot = resolve(busytexDir, '..', '..', '..');
const fixturesDir = join(repoRoot, 'fixtures');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.tex': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export function computeStats(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new Error('computeStats requires a non-empty array of numeric durations');
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  return {
    count: sorted.length,
    min: sorted[0],
    median,
    max: sorted[sorted.length - 1],
    samples,
  };
}

function findBrowserExecutable() {
  const candidates =
    process.platform === 'win32'
      ? [
          join(
            process.env.ProgramFiles || 'C:\\Program Files',
            'Google\\Chrome\\Application\\chrome.exe',
          ),
          join(
            process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
            'Google\\Chrome\\Application\\chrome.exe',
          ),
          join(
            process.env.ProgramFiles || 'C:\\Program Files',
            'Microsoft\\Edge\\Application\\msedge.exe',
          ),
        ]
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find((p) => existsSync(p)) || null;
}

function createBenchmarkHtml() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self';"
    />
    <title>ResumeForge RF-010 — Benchmark & Cancellation Spike</title>
  </head>
  <body>
    <script src="./bench-client.js"></script>
  </body>
</html>`;
}

function createBenchmarkClientJs() {
  return `'use strict';

function spawnAndInitWorker() {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const worker = new Worker('./worker.js');
    worker.onmessage = ev => {
      const m = ev.data || {};
      if (m.exception) return reject(new Error(m.exception));
      if (m.initialized) resolve({ worker, initMs: Math.round(performance.now() - start) });
    };
    worker.onerror = ev => reject(new Error('Worker error: ' + ev.message));
    worker.postMessage({ cmd: 'init' });
  });
}

function compileWithTimeout(worker, texSource, timeoutMs) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      resolve({ timedOut: true, cancelled: true, ms: Math.round(performance.now() - start) });
    }, timeoutMs);

    worker.onmessage = ev => {
      const m = ev.data || {};
      if (m.exception) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(m.exception));
        }
        return;
      }
      if (m.compiled) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ timedOut: false, cancelled: false, ms: Math.round(performance.now() - start), compiled: m.compiled });
        }
      }
    };
    worker.onerror = ev => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error('Worker error: ' + ev.message));
      }
    };
    worker.postMessage({
      cmd: 'compile',
      files: [{ path: 'main.tex', contents: texSource }],
      main_tex_path: 'main.tex',
    });
  });
}

function bytesToBase64(u8) {
  let bin = '';
  for (let i = 0; i < u8.length; i += 8192) {
    bin += String.fromCharCode(...u8.subarray(i, i + 8192));
  }
  return btoa(bin);
}

window.__runBenchmarkPhase = async () => {
  const validTex = await (await fetch('./fixtures/sample-resume.tex')).text();
  const { worker, initMs } = await spawnAndInitWorker();
  window.__activeWorker = worker;

  const cold = await compileWithTimeout(worker, validTex, 30000);
  const warmRuns = [];
  for (let i = 0; i < 5; i++) {
    const run = await compileWithTimeout(worker, validTex, 30000);
    warmRuns.push({
      ms: run.ms,
      exitCode: run.compiled?.exit_code ?? -1,
      pdfBytes: run.compiled?.pdf ? run.compiled.pdf.length : 0,
    });
  }

  // Invalid TeX error check on same worker
  const invalidTex = '\\\\documentclass{article}\\\\begin{document}\\\\undefinedrf010cmd\\\\end{document}';
  const invalid = await compileWithTimeout(worker, invalidTex, 15000);

  return {
    initMs,
    coldCompileMs: cold.ms,
    coldExitCode: cold.compiled?.exit_code ?? -1,
    coldPdfBytes: cold.compiled?.pdf ? cold.compiled.pdf.length : 0,
    warmRuns,
    invalidCompile: {
      ms: invalid.ms,
      exitCode: invalid.compiled?.exit_code ?? -1,
      pdfBytes: invalid.compiled?.pdf ? invalid.compiled.pdf.length : 0,
      errorLogged: String(invalid.compiled?.log || '').includes('Undefined control sequence'),
    },
  };
};

window.__runCancelAndRecoverPhase = async () => {
  const runawayTex = await (await fetch('./runaway.tex')).text();
  const validTex = await (await fetch('./fixtures/sample-resume.tex')).text();
  const worker = window.__activeWorker;

  // Trigger runaway loop and cancel/terminate after 2000ms
  const runaway = await compileWithTimeout(worker, runawayTex, 2000);
  window.__activeWorker = null;

  // Reinitialize a fresh worker and compile valid fixture
  const { worker: freshWorker, initMs: reinitMs } = await spawnAndInitWorker();
  const recovered = await compileWithTimeout(freshWorker, validTex, 30000);
  freshWorker.terminate();

  let pdfBase64 = '';
  let pdfBytes = 0;
  let pdfHeaderValid = false;
  if (recovered.compiled?.pdf && recovered.compiled.pdf.length > 0) {
    const u8 = new Uint8Array(recovered.compiled.pdf);
    pdfBytes = u8.length;
    pdfHeaderValid = new TextDecoder('ascii').decode(u8.slice(0, 5)) === '%PDF-';
    pdfBase64 = bytesToBase64(u8);
  }

  return {
    runaway: {
      timedOut: runaway.timedOut,
      cancelled: runaway.cancelled,
      terminatedAfterMs: runaway.ms,
    },
    recovery: {
      reinitMs,
      compileMs: recovered.ms,
      exitCode: recovered.compiled?.exit_code ?? -1,
      pdfBytes,
      pdfHeaderValid,
      pdfBase64,
    },
  };
};
`;
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.ws.close();
  }
}

async function waitForDevToolsPort(child) {
  return new Promise((resolve, reject) => {
    let buf = '';
    const onData = (chunk) => {
      buf += chunk.toString();
      const m = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (m) {
        child.stderr.off('data', onData);
        resolve(Number(m[1]));
      }
    };
    child.stderr.on('data', onData);
    setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port')), 15000);
  });
}

async function getHeapMetricsMb(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const map = Object.fromEntries(metrics.map((m) => [m.name, m.value]));
  return {
    jsHeapUsedMiB: Number(((map.JSHeapUsedSize || 0) / 1048576).toFixed(2)),
    jsHeapTotalMiB: Number(((map.JSHeapTotalSize || 0) / 1048576).toFixed(2)),
  };
}

function measurePinnedAssetSizes() {
  const manifest = JSON.parse(readFileSync(join(busytexDir, 'manifest.json'), 'utf8'));
  let rawBytes = 0;
  let gzipBytes = 0;
  const breakdown = [];
  for (const file of manifest.files) {
    const buf = readFileSync(resolve(busytexDir, file.path));
    const gz = gzipSync(buf, { level: 6 }).length;
    rawBytes += buf.length;
    gzipBytes += gz;
    breakdown.push({
      path: file.path,
      rawMiB: Number((buf.length / 1048576).toFixed(2)),
      gzipMiB: Number((gz / 1048576).toFixed(2)),
    });
  }
  return {
    fileCount: manifest.files.length,
    rawBytes,
    rawMiB: Number((rawBytes / 1048576).toFixed(2)),
    gzipBytes,
    gzipMiB: Number((gzipBytes / 1048576).toFixed(2)),
    breakdown,
  };
}

async function main() {
  for (const required of [
    'busytex.wasm',
    'busytex.js',
    'busytex_pipeline.js',
    'texlive-basic.js',
    'texlive-basic.data',
  ]) {
    if (!existsSync(join(vendorDir, required))) {
      throw new Error(
        `Missing local-only vendor file ${required}. Run: node experiments/compiler/busytex/fetch-assets.mjs`,
      );
    }
  }

  const assetSizes = measurePinnedAssetSizes();

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] });
      return res.end(createBenchmarkHtml());
    }
    if (urlPath === '/bench-client.js') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.js'] });
      return res.end(createBenchmarkClientJs());
    }
    if (urlPath === '/worker.js') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.js'] });
      return res.end(readFileSync(join(spikeDir, 'worker.js')));
    }
    if (urlPath === '/runaway.tex') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.tex'] });
      return res.end(readFileSync(join(spikeDir, 'runaway.tex')));
    }
    if (urlPath === '/fixtures/sample-resume.tex') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.tex'] });
      return res.end(readFileSync(join(fixturesDir, 'sample-resume.tex')));
    }
    const vendorAllowlist = new Set([
      '/busytex.wasm',
      '/busytex.js',
      '/busytex_pipeline.js',
      '/texlive-basic.js',
      '/texlive-basic.data',
    ]);
    if (vendorAllowlist.has(urlPath)) {
      const ext = urlPath.slice(urlPath.lastIndexOf('.'));
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] });
      return res.end(readFileSync(join(vendorDir, urlPath.slice(1))));
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;

  const browserPath = findBrowserExecutable();
  if (!browserPath) {
    server.close();
    throw new Error('No Chrome/Edge executable found on this machine.');
  }

  const profileDir = mkdtempSync(join(tmpdir(), 'resumeforge-bench-chrome-'));
  const child = spawn(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  let cdp;
  try {
    const debugPort = await waitForDevToolsPort(child);
    const targets = await fetch(`http://127.0.0.1:${debugPort}/json`).then((r) => r.json());
    const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) throw new Error('No page target found in Chrome DevTools');

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Performance.enable');

    const loadDone = new Promise((r) => cdp.on('Page.loadEventFired', r));
    await cdp.send('Page.navigate', { url: baseUrl });
    await loadDone;

    const memBefore = await getHeapMetricsMb(cdp);

    const benchEval = await cdp.send('Runtime.evaluate', {
      expression: 'window.__runBenchmarkPhase()',
      awaitPromise: true,
      returnByValue: true,
    });
    const bench = benchEval.result?.value;
    if (!bench) throw new Error(`Benchmark phase failed: ${JSON.stringify(benchEval)}`);

    const memAfterBench = await getHeapMetricsMb(cdp);

    const cancelEval = await cdp.send('Runtime.evaluate', {
      expression: 'window.__runCancelAndRecoverPhase()',
      awaitPromise: true,
      returnByValue: true,
    });
    const cancelAndRecover = cancelEval.result?.value;
    if (!cancelAndRecover)
      throw new Error(`Cancel/recover phase failed: ${JSON.stringify(cancelEval)}`);

    const memAfterRecover = await getHeapMetricsMb(cdp);

    const pdfBuf = Buffer.from(cancelAndRecover.recovery.pdfBase64, 'base64');
    delete cancelAndRecover.recovery.pdfBase64;
    const expected = JSON.parse(readFileSync(join(fixturesDir, 'expected-text.json'), 'utf8'));
    const recoveryExtraction = verifyExtractedText(extractTextFromPdfBytes(pdfBuf), expected);

    const warmStats = computeStats(bench.warmRuns.map((r) => r.ms));
    const allWarmValid = bench.warmRuns.every((r) => r.exitCode === 0 && r.pdfBytes > 0);

    const passed =
      bench.coldExitCode === 0 &&
      bench.coldPdfBytes > 0 &&
      allWarmValid &&
      bench.invalidCompile.exitCode !== 0 &&
      bench.invalidCompile.errorLogged === true &&
      cancelAndRecover.runaway.cancelled === true &&
      cancelAndRecover.recovery.exitCode === 0 &&
      cancelAndRecover.recovery.pdfHeaderValid === true &&
      recoveryExtraction.passed === true;

    console.log(
      JSON.stringify(
        {
          browserBinary: browserPath.split(/[\\/]/).pop(),
          passed,
          assetSizes,
          timings: {
            initMs: bench.initMs,
            coldCompileMs: bench.coldCompileMs,
            warm: warmStats,
          },
          invalidCompile: bench.invalidCompile,
          runaway: cancelAndRecover.runaway,
          recovery: {
            ...cancelAndRecover.recovery,
            extraction: recoveryExtraction,
          },
          memory: {
            beforeInit: memBefore,
            afterFiveWarmRuns: memAfterBench,
            afterCancelAndRecovery: memAfterRecover,
          },
        },
        null,
        2,
      ),
    );

    if (!passed) process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    child.kill();
    server.close();
    try {
      rmSync(profileDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows profile lock race
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
