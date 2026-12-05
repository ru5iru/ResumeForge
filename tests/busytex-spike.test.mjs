import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyExtractedText } from '../experiments/compiler/busytex/spike/run-spike.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function validateBusyTexSpike(html, workerJs, spikeJs) {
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

  assert(
    !workerJs.includes('load_shell_handler_script'),
    'hardened worker must omit load_shell_handler_script',
  );
  assert(
    workerJs.includes('false, // shell_escape strictly disabled'),
    'hardened worker must disable shell_escape',
  );
  assert(
    workerJs.includes('null, // remote_endpoint disabled'),
    'hardened worker must disable remote_endpoint',
  );
  assert(!/https?:\/\//i.test(workerJs), 'worker.js must not contain external URLs');
  assert(
    !/fetch\(\s*['"]https?:\/\//i.test(spikeJs),
    'spike.js must not fetch external HTTP/HTTPS URLs',
  );
}

test('BusyTeX browser spike enforces same-origin CSP, disables shell escape, and has no external URLs', () => {
  const html = read('experiments/compiler/busytex/spike/index.html');
  const workerJs = read('experiments/compiler/busytex/spike/worker.js');
  const spikeJs = read('experiments/compiler/busytex/spike/spike.js');
  assert.doesNotThrow(() => validateBusyTexSpike(html, workerJs, spikeJs));
});

test('BusyTeX spike validator rejects shell-handler hook, permissive CSP, and external URLs', () => {
  const html = read('experiments/compiler/busytex/spike/index.html');
  const workerJs = read('experiments/compiler/busytex/spike/worker.js');
  const spikeJs = read('experiments/compiler/busytex/spike/spike.js');

  assert.throws(
    () =>
      validateBusyTexSpike(html.replace("connect-src 'self'", 'connect-src *'), workerJs, spikeJs),
    /connect-src/,
  );

  assert.throws(
    () => validateBusyTexSpike(html, `${workerJs}\n// load_shell_handler_script`, spikeJs),
    /load_shell_handler_script/,
  );

  assert.throws(
    () =>
      validateBusyTexSpike(html, workerJs, `${spikeJs}\nfetch("https://cdn.example.invalid/x");`),
    /external HTTP\/HTTPS/,
  );
});

test('verifyExtractedText passes on ordered synthetic text and rejects reordered or missing tokens', () => {
  const expected = JSON.parse(read('fixtures/expected-text.json'));
  const validText = [
    'Alex Example',
    'alex@example.com | +94 70 000 0000 | Colombo',
    'Professional Summary',
    'Work Experience',
    'Software Engineer, Example Systems',
    'Developed REST APIs using Java and Spring Boot.',
    'Technical Skills',
    'Java, C#; R&D; 100% synthetic content.',
    'Education',
    'BSc Computer Science, Example University, 2023.',
  ].join('\n');

  assert.deepEqual(verifyExtractedText(validText, expected), {
    passed: true,
    missingAnchors: [],
    missingRequired: [],
  });

  const reordered = validText.replace('Education', 'SummaryFirst');
  const badOrder = verifyExtractedText(reordered, expected);
  assert.equal(badOrder.passed, false);
  assert(badOrder.missingAnchors.includes('Education'));

  const missingToken = verifyExtractedText(validText.replace('R&D', 'R and D'), expected);
  assert.equal(missingToken.passed, false);
  assert.deepEqual(missingToken.missingRequired, ['R&D']);
});
