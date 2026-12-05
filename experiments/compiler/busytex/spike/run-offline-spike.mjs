import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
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

function createOfflineHtml() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self';"
    />
    <title>ResumeForge RF-009 — Offline Compiler Proof</title>
  </head>
  <body>
    <script src="./offline-client.js"></script>
  </body>
</html>`;
}

function createOfflineClientJs() {
  return `'use strict';

window.__installOfflineSw = async () => {
  if (!('serviceWorker' in navigator)) throw new Error('ServiceWorker API unavailable');
  const reg = await navigator.serviceWorker.register('./offline-sw.js', { scope: './' });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise(resolve => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
    });
  }
  const cache = await caches.open('resumeforge-rf009-v1');
  const keys = await cache.keys();
  return {
    scope: reg.scope,
    controlled: Boolean(navigator.serviceWorker.controller),
    cachedCount: keys.length,
  };
};

window.__runOfflineCompile = async () => {
  const texSource = await (await fetch('./fixtures/sample-resume.tex')).text();
  const worker = new Worker('./worker.js');
  const waitMsg = pred => new Promise((res, rej) => {
    worker.onmessage = ev => {
      const m = ev.data || {};
      if (m.exception) return rej(new Error(m.exception));
      if (pred(m)) res(m);
    };
    worker.onerror = ev => rej(new Error('Worker error: ' + ev.message));
  });

  const initStart = performance.now();
  const initP = waitMsg(m => Boolean(m.initialized));
  worker.postMessage({ cmd: 'init' });
  await initP;
  const initMs = Math.round(performance.now() - initStart);

  // 1. Compile valid synthetic fixture while offline
  const validStart = performance.now();
  const validP = waitMsg(m => Boolean(m.compiled));
  worker.postMessage({ cmd: 'compile', files: [{ path: 'main.tex', contents: texSource }], main_tex_path: 'main.tex' });
  const { compiled: validRes } = await validP;
  const validMs = Math.round(performance.now() - validStart);

  let pdfBase64 = '';
  let pdfBytes = 0;
  let pdfHeaderValid = false;
  if (validRes.pdf && validRes.pdf.length > 0) {
    const u8 = new Uint8Array(validRes.pdf);
    pdfBytes = u8.length;
    pdfHeaderValid = new TextDecoder('ascii').decode(u8.slice(0, 5)) === '%PDF-';
    let bin = '';
    for (let i = 0; i < u8.length; i += 8192) {
      bin += String.fromCharCode(...u8.subarray(i, i + 8192));
    }
    pdfBase64 = btoa(bin);
  }

  // 2. Compile missing-package fixture while offline (must fail locally, no remote fetch)
  const missingTex = '\\\\documentclass{article}\\\\usepackage{nonexistentrf009pkg}\\\\begin{document}Hello\\\\end{document}';
  const missStart = performance.now();
  const missP = waitMsg(m => Boolean(m.compiled));
  worker.postMessage({ cmd: 'compile', files: [{ path: 'main.tex', contents: missingTex }], main_tex_path: 'main.tex' });
  const { compiled: missRes } = await missP;
  const missMs = Math.round(performance.now() - missStart);

  worker.terminate();

  return {
    navigatorOnLine: navigator.onLine,
    controlledBySw: Boolean(navigator.serviceWorker.controller),
    initMs,
    validCompile: {
      ms: validMs,
      exitCode: validRes.exit_code,
      pdfBytes,
      pdfHeaderValid,
      pdfBase64,
    },
    missingPackageCompile: {
      ms: missMs,
      exitCode: missRes.exit_code,
      pdfBytes: missRes.pdf ? missRes.pdf.length : 0,
      missingPkgLogged: String(missRes.log || '').includes('nonexistentrf009pkg.sty'),
      logTail: String(missRes.log || '').slice(-400),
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

  let isOfflinePhase = false;
  const onlineServerRequests = [];
  const offlineServerRequests = [];

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const entry = `${req.method} ${urlPath}`;
    if (isOfflinePhase) offlineServerRequests.push(entry);
    else onlineServerRequests.push(entry);

    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] });
      return res.end(createOfflineHtml());
    }
    if (urlPath === '/offline-client.js') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.js'] });
      return res.end(createOfflineClientJs());
    }
    if (urlPath === '/offline-sw.js') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.js'] });
      return res.end(readFileSync(join(spikeDir, 'offline-sw.js')));
    }
    if (urlPath === '/worker.js') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.js'] });
      return res.end(readFileSync(join(spikeDir, 'worker.js')));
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
  const origin = `http://127.0.0.1:${port}`;
  const baseUrl = `${origin}/`;

  const browserPath = findBrowserExecutable();
  if (!browserPath) {
    server.close();
    throw new Error('No Chrome/Edge executable found on this machine.');
  }

  const profileDir = mkdtempSync(join(tmpdir(), 'resumeforge-offline-chrome-'));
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
    await cdp.send('Network.enable');
    await cdp.send('Runtime.enable');

    const observedNetworkUrls = [];
    const resumeDataTransfers = [];
    cdp.on('Network.requestWillBeSent', (params) => {
      const url = params.request?.url || '';
      const method = params.request?.method || 'GET';
      observedNetworkUrls.push({ phase: isOfflinePhase ? 'offline' : 'online', method, url });
      if (method !== 'GET' && method !== 'HEAD') {
        resumeDataTransfers.push({ method, url });
      }
    });

    const waitForLoad = () =>
      new Promise((resolve) => {
        const handler = () => resolve();
        cdp.on('Page.loadEventFired', handler);
      });

    // Phase 1: Online install & Service Worker pre-cache
    const load1 = waitForLoad();
    await cdp.send('Page.navigate', { url: baseUrl });
    await load1;

    const installEval = await cdp.send('Runtime.evaluate', {
      expression: 'window.__installOfflineSw()',
      awaitPromise: true,
      returnByValue: true,
    });
    const installResult = installEval.result?.value;
    if (!installResult?.controlled) {
      throw new Error(`Service worker install failed: ${JSON.stringify(installEval)}`);
    }

    // Phase 2: Disable browser network AND shut down the local HTTP server completely
    isOfflinePhase = true;
    server.close();
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    });

    // Clean offline reload served strictly from Service Worker Cache Storage
    const load2 = waitForLoad();
    await cdp.send('Page.reload', { ignoreCache: false });
    await load2;

    const offlineEval = await cdp.send('Runtime.evaluate', {
      expression: 'window.__runOfflineCompile()',
      awaitPromise: true,
      returnByValue: true,
    });
    const offlineResult = offlineEval.result?.value;
    if (!offlineResult) {
      throw new Error(`Offline compile evaluation failed: ${JSON.stringify(offlineEval)}`);
    }

    const pdfBuf = Buffer.from(offlineResult.validCompile.pdfBase64, 'base64');
    delete offlineResult.validCompile.pdfBase64;
    const expected = JSON.parse(readFileSync(join(fixturesDir, 'expected-text.json'), 'utf8'));
    const extraction = verifyExtractedText(extractTextFromPdfBytes(pdfBuf), expected);

    const thirdPartyRequests = observedNetworkUrls.filter((r) =>
      r.url.startsWith('http://') || r.url.startsWith('https://')
        ? !r.url.startsWith(origin)
        : false,
    );

    const passed =
      installResult.cachedCount === 10 &&
      offlineResult.navigatorOnLine === false &&
      offlineResult.controlledBySw === true &&
      offlineServerRequests.length === 0 &&
      thirdPartyRequests.length === 0 &&
      resumeDataTransfers.length === 0 &&
      offlineResult.validCompile.exitCode === 0 &&
      offlineResult.validCompile.pdfHeaderValid === true &&
      extraction.passed === true &&
      offlineResult.missingPackageCompile.exitCode !== 0 &&
      offlineResult.missingPackageCompile.pdfBytes === 0 &&
      offlineResult.missingPackageCompile.missingPkgLogged === true;

    console.log(
      JSON.stringify(
        {
          browserBinary: browserPath.split(/[\\/]/).pop(),
          passed,
          installResult,
          onlineServerRequestCount: onlineServerRequests.length,
          offlineServerRequests,
          thirdPartyRequests,
          resumeDataTransfers,
          offlineResult,
          extraction,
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

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
