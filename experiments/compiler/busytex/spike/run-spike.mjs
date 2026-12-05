import http from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

function findBrowserExecutable(requested = 'chrome') {
  const winPaths = {
    chrome: [
      join(
        process.env.ProgramFiles || 'C:\\Program Files',
        'Google\\Chrome\\Application\\chrome.exe',
      ),
      join(
        process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
        'Google\\Chrome\\Application\\chrome.exe',
      ),
    ],
    edge: [
      join(
        process.env.ProgramFiles || 'C:\\Program Files',
        'Microsoft\\Edge\\Application\\msedge.exe',
      ),
      join(
        process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
        'Microsoft\\Edge\\Application\\msedge.exe',
      ),
    ],
    firefox: [
      join(process.env.ProgramFiles || 'C:\\Program Files', 'Mozilla Firefox\\firefox.exe'),
      join(
        process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
        'Mozilla Firefox\\firefox.exe',
      ),
    ],
  };
  const posixPaths = {
    chrome: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
    edge: ['/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'],
    firefox: ['/usr/bin/firefox'],
  };
  const candidates =
    (process.platform === 'win32' ? winPaths[requested] : posixPaths[requested]) || [];
  return candidates.find((p) => existsSync(p)) || null;
}

/**
 * Independent zero-dependency PDF text extractor for pdfTeX streams
 * (supports PDF 1.5 /ObjStm, per-font /ToUnicode CMaps, Tf font switching, and TJ/Tj operators).
 */
export function extractTextFromPdfBytes(pdfBuffer) {
  const latin1 = pdfBuffer.toString('latin1');
  const objects = new Map();
  const streamByObj = new Map();

  for (const m of latin1.matchAll(/(\d+)\s+0\s+obj\b/g)) {
    const objNum = Number(m[1]);
    const bodyStart = m.index + m[0].length;
    const endObj = latin1.indexOf('endobj', bodyStart);
    if (endObj < 0) continue;
    const body = latin1.slice(bodyStart, endObj);
    objects.set(objNum, body);

    const streamKw = body.indexOf('stream');
    if (streamKw >= 0) {
      let dataOffset = bodyStart + streamKw + 6;
      if (latin1[dataOffset] === '\r' && latin1[dataOffset + 1] === '\n') dataOffset += 2;
      else if (latin1[dataOffset] === '\n') dataOffset += 1;
      else continue;
      const endStream = latin1.indexOf('endstream', dataOffset);
      if (endStream < 0 || endStream > endObj) continue;
      const rawSlice = pdfBuffer.subarray(dataOffset, endStream);
      const dict = body.slice(0, streamKw);
      let decoded = '';
      if (dict.includes('/FlateDecode')) {
        try {
          decoded = inflateSync(rawSlice).toString('latin1');
        } catch {
          continue;
        }
      } else {
        decoded = rawSlice.toString('latin1');
      }
      streamByObj.set(objNum, decoded);

      // Unpack PDF 1.5 compressed object streams (/Type /ObjStm)
      if (dict.includes('/ObjStm')) {
        const firstMatch = dict.match(/\/First\s+(\d+)/);
        if (firstMatch) {
          const first = Number(firstMatch[1]);
          const headerNums = decoded.slice(0, first).trim().split(/\s+/).map(Number);
          const content = decoded.slice(first);
          for (let i = 0; i + 1 < headerNums.length; i += 2) {
            const innerObjNum = headerNums[i];
            const innerStart = headerNums[i + 1];
            const innerEnd = i + 3 < headerNums.length ? headerNums[i + 3] : content.length;
            objects.set(innerObjNum, content.slice(innerStart, innerEnd));
          }
        }
      }
    }
  }

  const parseCMap = (text) => {
    const map = new Map();
    if (!text) return map;
    for (const block of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
      for (const m of block[1].matchAll(/<([0-9A-Fa-f]{2,4})>\s*<([0-9A-Fa-f]{2,16})>/g)) {
        const code = parseInt(m[1], 16);
        const hex = m[2];
        let out = '';
        for (let i = 0; i < hex.length; i += 4)
          out += String.fromCodePoint(parseInt(hex.slice(i, i + 4), 16));
        map.set(code, out);
      }
    }
    for (const block of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
      for (const m of block[1].matchAll(
        /<([0-9A-Fa-f]{2,4})>\s*<([0-9A-Fa-f]{2,4})>\s*<([0-9A-Fa-f]{2,8})>/g,
      )) {
        const start = parseInt(m[1], 16);
        const end = parseInt(m[2], 16);
        let dst = parseInt(m[3], 16);
        for (let code = start; code <= end; code++, dst++) {
          map.set(code, String.fromCodePoint(dst));
        }
      }
    }
    return map;
  };

  // Map resource font names (/F15, etc.) -> their font object's /ToUnicode CMap
  const fontCMaps = new Map();
  for (const body of objects.values()) {
    for (const fontDict of body.matchAll(/\/Font\s*<<([^>]+)>>/g)) {
      for (const ref of fontDict[1].matchAll(/\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+0\s+R/g)) {
        const fontName = ref[1];
        const fontObjBody = objects.get(Number(ref[2])) || '';
        const toUni = fontObjBody.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
        if (toUni) {
          fontCMaps.set(fontName, parseCMap(streamByObj.get(Number(toUni[1]))));
        }
      }
    }
  }

  const decodePdfString = (raw, cmap) => {
    let out = '';
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === '\\' && i + 1 < raw.length) {
        const next = raw[++i];
        if (next >= '0' && next <= '7') {
          let oct = next;
          if (raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i];
          if (raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i];
          const code = parseInt(oct, 8);
          out += cmap?.get(code) ?? String.fromCharCode(code);
          continue;
        }
        const escMap = {
          n: '\n',
          r: '\r',
          t: '\t',
          b: '\b',
          f: '\f',
          '(': '(',
          ')': ')',
          '\\': '\\',
        };
        const mapped = escMap[next] ?? next;
        const code = mapped.charCodeAt(0);
        out += cmap?.get(code) ?? mapped;
      } else {
        const code = ch.charCodeAt(0);
        out += cmap?.get(code) ?? ch;
      }
    }
    return out;
  };

  const parts = [];
  for (const s of streamByObj.values()) {
    if (!s.includes('BT') || !s.includes('ET')) continue;
    let activeFont = null;
    for (const block of s.matchAll(/(?:^|\s)BT\s([\s\S]*?)\sET(?=\s|$)/g)) {
      const body = block[1];
      let line = '';
      const opRe =
        /\/([A-Za-z0-9_+.-]+)\s+[-\d.]+\s+Tf|\[((?:[^\]\\]|\\.|(?:\((?:[^()\\]|\\.)*\)))*)\]\s*TJ|\(((?:[^()\\]|\\.)*)\)\s*Tj|T\*|-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)\s+T[dD]/g;
      for (const m of body.matchAll(opRe)) {
        if (m[1] !== undefined) {
          activeFont = m[1];
        } else if (m[2] !== undefined) {
          const cmap = fontCMaps.get(activeFont);
          const itemRe = /\(((?:[^()\\]|\\.)*)\)|(-?\d+(?:\.\d+)?)/g;
          for (const item of m[2].matchAll(itemRe)) {
            if (item[1] !== undefined) line += decodePdfString(item[1], cmap);
            else if (item[2] !== undefined && Number(item[2]) < -180) line += ' ';
          }
        } else if (m[3] !== undefined) {
          line += decodePdfString(m[3], fontCMaps.get(activeFont));
        } else if (m[4] !== undefined && Math.abs(Number(m[4])) > 2) {
          line += '\n';
        } else if (m[0] === 'T*') {
          line += '\n';
        }
      }
      if (line.trim()) parts.push(line.trim());
    }
  }
  return parts.join('\n').replace(/[ \t]+/g, ' ');
}

export function verifyExtractedText(extractedText, expected) {
  const normalized = extractedText.replace(/-\n/g, '-').replace(/\s+/g, ' ');
  let pos = 0;
  const missingAnchors = [];
  for (const anchor of expected.orderedAnchors) {
    const idx = normalized.indexOf(anchor, pos);
    if (idx < pos) {
      missingAnchors.push(anchor);
    } else {
      pos = idx + anchor.length;
    }
  }
  const missingRequired = expected.requiredText.filter((token) => !normalized.includes(token));
  return {
    passed: missingAnchors.length === 0 && missingRequired.length === 0,
    missingAnchors,
    missingRequired,
  };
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

  const requests = [];
  let capturedPdf = null;
  let resolveReport;
  const reportPromise = new Promise((r) => {
    resolveReport = r;
  });

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    requests.push(`${req.method} ${urlPath}`);

    if (req.method === 'POST' && urlPath === '/api/pdf') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        capturedPdf = Buffer.concat(chunks);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"ok":true}');
      });
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/report') {
      let raw = '';
      req.on('data', (c) => {
        raw += c;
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

    if (urlPath === '/' || urlPath === '/index.html')
      return serveFile(res, join(spikeDir, 'index.html'), '.html');
    if (urlPath === '/spike.js') return serveFile(res, join(spikeDir, 'spike.js'), '.js');
    if (urlPath === '/worker.js') return serveFile(res, join(spikeDir, 'worker.js'), '.js');

    const vendorAllowlist = new Set([
      '/busytex.wasm',
      '/busytex.js',
      '/busytex_pipeline.js',
      '/texlive-basic.js',
      '/texlive-basic.data',
    ]);
    if (vendorAllowlist.has(urlPath)) {
      const ext = urlPath.slice(urlPath.lastIndexOf('.'));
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
    console.log(`Serving BusyTeX RF-007 spike at ${baseUrl} (Ctrl+C to stop)`);
    return;
  }

  const browserArg = process.argv.find((a) => a.startsWith('--browser='));
  const browserKind = browserArg ? browserArg.slice('--browser='.length).toLowerCase() : 'chrome';
  const browserPath = findBrowserExecutable(browserKind);
  if (!browserPath) {
    server.close();
    throw new Error(`Requested browser "${browserKind}" executable not found on this machine.`);
  }

  const profileDir = mkdtempSync(join(tmpdir(), `resumeforge-busytex-${browserKind}-`));
  const browserArgs =
    browserKind === 'firefox'
      ? ['--headless', '-no-remote', '-profile', profileDir, baseUrl]
      : [
          '--headless=new',
          '--disable-gpu',
          '--no-first-run',
          '--no-default-browser-check',
          `--user-data-dir=${profileDir}`,
          baseUrl,
        ];
  const child = spawn(browserPath, browserArgs, { stdio: ['ignore', 'ignore', 'pipe'] });

  let stderr = '';
  child.stderr.on('data', (d) => {
    stderr += d.toString();
  });

  const timeout = setTimeout(() => {
    child.kill();
    resolveReport({ error: 'Timed out waiting for BusyTeX browser spike report (90s)' });
  }, 90000);

  const report = await reportPromise;
  clearTimeout(timeout);
  child.kill();
  server.close();
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {
    // Windows may briefly hold Chrome profile locks after SIGTERM
  }

  let extraction = null;
  if (capturedPdf && capturedPdf.length > 0) {
    const tmpDir = join(repoRoot, '.tmp');
    mkdirSync(tmpDir, { recursive: true });
    writeFileSync(join(tmpDir, 'busytex-sample-resume.pdf'), capturedPdf);

    const extractedText = extractTextFromPdfBytes(capturedPdf);
    const expected = JSON.parse(readFileSync(join(fixturesDir, 'expected-text.json'), 'utf8'));
    extraction = {
      ...verifyExtractedText(extractedText, expected),
      extractedTextPreview: extractedText.slice(0, 800),
    };
  }

  console.log(
    JSON.stringify(
      {
        browserBinary: browserPath.split(/[\\/]/).pop(),
        requests,
        report,
        extraction,
        stderrSample: stderr.slice(0, 400),
      },
      null,
      2,
    ),
  );

  if (!report.pdfHeaderValid || !extraction?.passed) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
