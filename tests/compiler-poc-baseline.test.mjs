import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

const syntheticFixtures = [
  'fixtures/ambiguous-input.txt',
  'fixtures/expected-text.json',
  'fixtures/sample-input.txt',
  'fixtures/sample-resume.tex',
];

function lfSha256(filePath) {
  const normalized = read(filePath).replaceAll('\r\n', '\n');
  return createHash('sha256').update(Buffer.from(normalized, 'utf8')).digest('hex');
}

function validateCompilerPocBaseline(markdown, fixtureHashes) {
  const normalized = markdown.replaceAll('\r\n', '\n');

  for (const requiredToken of [
    '## 1. Baseline Environment',
    '## 2. Synthetic Fixtures and Integrity Hashes',
    '## 3. Repeatable Environment Inspection Commands',
    '## 4. Browser Compiler Candidates and Gate 0 Targets',
    '## 5. Gate 0 Evidence Matrix',
    'Node.js',
    'Google Chrome',
    'Microsoft Edge',
    'Mozilla Firefox',
    'SwiftLaTeX',
    'BusyTeX',
    'node -v',
  ]) {
    assert(
      normalized.includes(requiredToken),
      `Missing required baseline section or token: ${requiredToken}`,
    );
  }

  assert(
    !/\{\{[\s\S]*?\}\}/.test(normalized),
    'Baseline document must not contain unresolved placeholders',
  );
  assert(
    !/[A-Za-z]:\\Users\\|\/Users\/|\/home\//.test(normalized),
    'Baseline document must not leak machine-specific user paths',
  );

  for (const [fixturePath, expectedHash] of Object.entries(fixtureHashes)) {
    assert(normalized.includes(fixturePath), `Missing fixture reference: ${fixturePath}`);
    assert(
      normalized.includes(expectedHash),
      `Recorded SHA-256 for ${fixturePath} does not match current synthetic fixture (${expectedHash})`,
    );
  }
}

test('compiler-poc.md records required baseline environment, candidates, and current synthetic fixture hashes', () => {
  const doc = read('docs/evidence/compiler-poc.md');
  const hashes = Object.fromEntries(syntheticFixtures.map((f) => [f, lfSha256(f)]));
  assert.doesNotThrow(() => validateCompilerPocBaseline(doc, hashes));
});

test('compiler-poc baseline validator rejects fixture hash drift, missing candidates, and leaked user paths', () => {
  const doc = read('docs/evidence/compiler-poc.md');
  const hashes = Object.fromEntries(syntheticFixtures.map((f) => [f, lfSha256(f)]));

  assert.throws(
    () =>
      validateCompilerPocBaseline(doc, { ...hashes, 'fixtures/sample-resume.tex': '0'.repeat(64) }),
    /does not match current synthetic fixture/,
  );

  assert.throws(
    () => validateCompilerPocBaseline(doc.replaceAll('SwiftLaTeX', 'UnknownEngine'), hashes),
    /SwiftLaTeX/,
  );

  assert.throws(
    () => validateCompilerPocBaseline(`${doc}\nPath: C:\\Users\\alice\\secret.tex\n`, hashes),
    /machine-specific user paths/,
  );
});
