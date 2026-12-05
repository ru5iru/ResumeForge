import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractTextFromPdfBytes, verifyExtractedText } from './run-spike.mjs';
import { detectUnsupportedScripts } from './script-scope.mjs';

const spikeDir = dirname(fileURLToPath(import.meta.url));
const busytexDir = resolve(spikeDir, '..');
const vendorDir = join(busytexDir, 'vendor');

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

function countPdfPages(pdfBuffer) {
  const latin1 = pdfBuffer.toString('latin1');
  const direct = latin1.match(/\/Type\s*\/Pages[\s\S]{0,120}?\/Count\s+(\d+)/);
  if (direct) return Number(direct[1]);
  // Check PDF 1.5 compressed /ObjStm streams
  for (const m of latin1.matchAll(/\/ObjStm[\s\S]{0,120}?stream(\r?\n)/g)) {
    const dataStart = m.index + m[0].length;
    const endStream = latin1.indexOf('endstream', dataStart);
    if (endStream < 0) continue;
    try {
      const decoded = inflateSync(pdfBuffer.subarray(dataStart, endStream)).toString('latin1');
      const inner = decoded.match(/\/Type\s*\/Pages[\s\S]{0,120}?\/Count\s+(\d+)/);
      if (inner) return Number(inner[1]);
    } catch {
      // ignore non-deflate slice
    }
  }
  return (latin1.match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
}

function extractLoadedPackages(logText) {
  const pkgs = new Set();
  for (const m of String(logText).matchAll(/Package:\s+([A-Za-z0-9_.-]+)\s+([^\r\n]+)/g)) {
    pkgs.add(`${m[1]} (${m[2].trim()})`);
  }
  return Array.from(pkgs).sort();
}

function createUnicodePageHtml() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self';"
    />
    <title>ResumeForge RF-008 — Unicode & Package Spike</title>
  </head>
  <body>
    <script src="./unicode-spike.js"></script>
  </body>
</html>`;
}

function createUnicodeClientJs() {
  return `'use strict';
async function run() {
  const report = { variants: {}, error: null };
  try {
    const baseTex = await (await fetch('./unicode-resume.tex')).text();
    const letterTex = baseTex.replace('a4paper', 'letterpaper');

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
    report.initMs = Math.round(performance.now() - initStart);

    for (const [name, tex] of [['a4', baseTex], ['letter', letterTex]]) {
      const start = performance.now();
      const doneP = waitMsg(m => Boolean(m.compiled));
      worker.postMessage({ cmd: 'compile', files: [{ path: 'main.tex', contents: tex }], main_tex_path: 'main.tex' });
      const { compiled } = await doneP;
      const ms = Math.round(performance.now() - start);
      const pdfBytes = compiled.pdf ? compiled.pdf.length : 0;
      if (pdfBytes > 0) {
        await fetch('./api/pdf/' + name, {
          method: 'POST',
          headers: { 'Content-Type': 'application/pdf' },
          body: new Uint8Array(compiled.pdf),
        });
      }
      report.variants[name] = {
        compileMs: ms,
        exitCode: compiled.exit_code,
        pdfBytes,
        log: compiled.log || '',
      };
    }
    worker.terminate();
  } catch (err) {
    report.error = err instanceof Error ? err.message : String(err);
  }
  await fetch('./api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  });
}
window.addEventListener('DOMContentLoaded', run);
`;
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

  const pdfs = {};
  let resolveReport;
  const reportPromise = new Promise((r) => {
    resolveReport = r;
  });

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'POST' && urlPath.startsWith('/api/pdf/')) {
      const name = urlPath.slice('/api/pdf/'.length);
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        pdfs[name] = Buffer.concat(chunks);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
      });
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/report') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
        resolveReport(JSON.parse(raw));
      });
      return;
    }

    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] });
      return res.end(createUnicodePageHtml());
    }
    if (urlPath === '/unicode-spike.js') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.js'] });
      return res.end(createUnicodeClientJs());
    }
    if (urlPath === '/worker.js') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.js'] });
      return res.end(readFileSync(join(spikeDir, 'worker.js')));
    }
    if (urlPath === '/unicode-resume.tex') {
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.tex'] });
      return res.end(readFileSync(join(spikeDir, 'unicode-resume.tex')));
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

  const profileDir = mkdtempSync(join(tmpdir(), 'resumeforge-unicode-chrome-'));
  const child = spawn(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${profileDir}`,
      baseUrl,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  const timeout = setTimeout(() => {
    child.kill();
    resolveReport({ error: 'Timed out waiting for RF-008 Unicode spike report (90s)' });
  }, 90000);

  const report = await reportPromise;
  clearTimeout(timeout);
  child.kill();
  server.close();
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {
    // Ignore Windows profile lock race
  }

  const expected = JSON.parse(readFileSync(join(spikeDir, 'unicode-expected.json'), 'utf8'));
  const results = {};
  let allPassed = !report.error;

  for (const name of ['a4', 'letter']) {
    const v = report.variants?.[name];
    const pdfBuf = pdfs[name];
    const missingGlyphWarnings = (v?.log || '')
      .split('\n')
      .filter((l) => l.includes('Missing character:'));
    const pages = pdfBuf ? countPdfPages(pdfBuf) : 0;
    const extracted = pdfBuf ? extractTextFromPdfBytes(pdfBuf) : '';
    const check = verifyExtractedText(extracted, expected);
    const packages = extractLoadedPackages(v?.log || '');

    const passed =
      v?.exitCode === 0 &&
      pdfBuf?.length > 0 &&
      missingGlyphWarnings.length === 0 &&
      pages >= 2 &&
      check.passed;
    if (!passed) allPassed = false;

    results[name] = {
      compileMs: v?.compileMs,
      exitCode: v?.exitCode,
      pdfBytes: pdfBuf?.length ?? 0,
      pages,
      missingGlyphWarnings,
      extraction: { ...check, tail: extracted.slice(-300) },
      loadedPackages: packages,
    };
  }

  const supportedWarnings = detectUnsupportedScripts(
    readFileSync(join(spikeDir, 'unicode-resume.tex'), 'utf8'),
  );
  const unsupportedSampleWarnings = detectUnsupportedScripts(
    'Name: කසුන් / தமிழ் (synthetic non-Latin test)',
  );

  console.log(
    JSON.stringify(
      {
        browserBinary: browserPath.split(/[\\/]/).pop(),
        initMs: report.initMs,
        allPassed,
        supportedFixtureWarnings: supportedWarnings,
        unsupportedSampleWarnings,
        results,
      },
      null,
      2,
    ),
  );

  if (!allPassed || supportedWarnings.length > 0 || unsupportedSampleWarnings.length < 2) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
