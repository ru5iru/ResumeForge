import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function validateSwiftLatexSpike(html, js) {
  assert(
    html.includes('Content-Security-Policy'),
    'spike index.html must declare Content-Security-Policy',
  );
  assert(html.includes("default-src 'self'"), "CSP must restrict default-src to 'self'");
  assert(html.includes("connect-src 'self'"), "CSP must restrict connect-src to 'self'");
  assert(html.includes("worker-src 'self'"), "CSP must restrict worker-src to 'self'");
  assert(
    !/https?:\/\//i.test(html),
    'spike index.html must not load external HTTP/HTTPS resources',
  );

  assert(js.includes('setTexliveEndpoint('), 'spike.js must override upstream texlive endpoint');
  assert(js.includes('/texlive/'), 'spike.js must point texlive endpoint to same-origin /texlive/');
  assert(
    !/fetch\(\s*['"]https?:\/\//i.test(js),
    'spike.js must not fetch external HTTP/HTTPS URLs',
  );
}

test('SwiftLaTeX browser spike enforces same-origin CSP and local texlive endpoint', () => {
  const html = read('experiments/compiler/swiftlatex/spike/index.html');
  const js = read('experiments/compiler/swiftlatex/spike/spike.js');
  assert.doesNotThrow(() => validateSwiftLatexSpike(html, js));
});

test('SwiftLaTeX spike validator rejects permissive CSP and external script/fetch URLs', () => {
  const html = read('experiments/compiler/swiftlatex/spike/index.html');
  const js = read('experiments/compiler/swiftlatex/spike/spike.js');

  assert.throws(
    () => validateSwiftLatexSpike(html.replace("connect-src 'self'", 'connect-src *'), js),
    /connect-src/,
  );

  assert.throws(
    () =>
      validateSwiftLatexSpike(
        `${html}\n<script src="https://cdn.example.invalid/x.js"></script>`,
        js,
      ),
    /external HTTP\/HTTPS/,
  );

  assert.throws(
    () =>
      validateSwiftLatexSpike(html, `${js}\nfetch("https://texlive2.swiftlatex.com/pdftex/x");`),
    /external HTTP\/HTTPS/,
  );
});
