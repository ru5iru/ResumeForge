import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const spikeDir = dirname(fileURLToPath(import.meta.url));
const swiftlatexDir = resolve(spikeDir, '..');
const vendorDir = join(swiftlatexDir, 'vendor');
const repoRoot = resolve(swiftlatexDir, '..', '..', '..');
const fixturesDir = join(repoRoot, 'fixtures');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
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
          join(
            process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
            'Microsoft\\Edge\\Application\\msedge.exe',
          ),
        ]
      : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return candidates.find((p) => existsSync(p)) || null;
}

function serveFile(res, filePath, ext) {
  if (!existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  res.end(readFileSync(filePath));
}

async function main() {
  const serveOnly = process.argv.includes('--serve-only');
  for (const required of ['PdfTeXEngine.js', 'swiftlatexpdftex.js', 'swiftlatexpdftex.wasm']) {
    if (!existsSync(join(vendorDir, required))) {
      throw new Error(
        `Missing local-only vendor file ${required}. Run: node experiments/compiler/swiftlatex/fetch-assets.mjs`,
      );
    }
  }

  const requests = [];
  const texliveRequests = [];
  let resolveReport;
  const reportPromise = new Promise((r) => {
    resolveReport = r;
  });

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    requests.push(`${req.method} ${urlPath}`);

    if (req.method === 'POST' && urlPath === '/api/report') {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
        try {
          resolveReport(JSON.parse(raw));
        } catch (err) {
          resolveReport({ error: `Invalid report JSON: ${err}` });
        }
      });
      return;
    }

    if (urlPath.startsWith('/texlive/')) {
      texliveRequests.push(urlPath);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No local TeX Live format/package bundle shipped in SwiftLaTeX v20022022');
      return;
    }

    if (urlPath === '/' || urlPath === '/index.html') {
      return serveFile(res, join(spikeDir, 'index.html'), '.html');
    }
    if (urlPath === '/spike.js') {
      return serveFile(res, join(spikeDir, 'spike.js'), '.js');
    }
    if (
      urlPath === '/PdfTeXEngine.js' ||
      urlPath === '/swiftlatexpdftex.js' ||
      urlPath === '/swiftlatexpdftex.wasm'
    ) {
      const ext = urlPath.endsWith('.wasm') ? '.wasm' : '.js';
      return serveFile(res, join(vendorDir, urlPath.slice(1)), ext);
    }
    if (urlPath === '/fixtures/sample-resume.tex' || urlPath === '/fixtures/expected-text.json') {
      const ext = urlPath.endsWith('.json') ? '.json' : '.tex';
      return serveFile(res, join(fixturesDir, urlPath.replace('/fixtures/', '')), ext);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/`;

  if (serveOnly) {
    console.log(`Serving SwiftLaTeX RF-005 spike at ${baseUrl} (Ctrl+C to stop)`);
    return;
  }

  const browserPath = findBrowserExecutable();
  if (!browserPath) {
    server.close();
    throw new Error('No Chrome/Edge executable found on this machine.');
  }

  const profileDir = mkdtempSync(join(tmpdir(), 'resumeforge-chrome-'));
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

  let stderr = '';
  child.stderr.on('data', (d) => {
    stderr += d.toString();
  });

  const timeout = setTimeout(() => {
    child.kill();
    resolveReport({ error: 'Timed out waiting for browser spike report (25s)' });
  }, 25000);

  const report = await reportPromise;
  clearTimeout(timeout);
  child.kill();
  server.close();
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {
    // Windows may briefly hold Chrome temp profile locks after SIGTERM
  }

  console.log(
    JSON.stringify(
      {
        browserBinary: browserPath.split(/[\\/]/).pop(),
        requests,
        texliveRequests,
        report,
        stderrSample: stderr.slice(0, 600),
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
