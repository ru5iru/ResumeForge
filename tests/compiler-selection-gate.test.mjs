import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function validateCompilerSelectionGate(adr2Text, pocText) {
  const adr2 = adr2Text.replaceAll('\r\n', '\n');
  const poc = pocText.replaceAll('\r\n', '\n');

  assert(/^- Status: Accepted$/m.test(adr2), 'ADR-0002 must be Accepted');
  assert(
    !/^- Owner approval:\s*pending\b/im.test(adr2),
    'ADR-0002 must not have pending owner approval',
  );
  assert(
    /^- Owner approval:.*Approved by repository owner/m.test(adr2),
    'ADR-0002 must record repository owner approval',
  );

  for (const required of [
    'TeXlyre BusyTeX',
    '46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86',
    'SwiftLaTeX `v20022022` (Rejected / NO-GO)',
    'Chrome `158.0.8127.88`',
    'Edge `158.0.4370.45`',
    'Firefox `161.0`',
    'docs/adr/0004-compiler-licensing.md',
    '76.60 MiB',
    'worker.terminate()',
  ]) {
    assert(adr2.includes(required), `ADR-0002 missing required Gate 0 evidence: ${required}`);
  }

  assert(
    poc.includes('**Gate status:** `SIGNED OFF`'),
    'compiler-poc.md must record Gate status SIGNED OFF',
  );
  assert(
    poc.includes('SELECTED in ADR-0002'),
    'compiler-poc.md must mark BusyTeX SELECTED in ADR-0002',
  );
}

test('RF-011 Gate 0 sign-off records accepted ADR-0002, multi-browser results, and owner approval', () => {
  const adr2 = read('docs/adr/0002-compiler-selection.md');
  const poc = read('docs/evidence/compiler-poc.md');
  assert.doesNotThrow(() => validateCompilerSelectionGate(adr2, poc));
});

test('Gate 0 sign-off validator rejects pending approval, missing Edge/Firefox results, or unsigned compiler-poc.md', () => {
  const adr2 = read('docs/adr/0002-compiler-selection.md');
  const poc = read('docs/evidence/compiler-poc.md');

  assert.throws(
    () =>
      validateCompilerSelectionGate(
        adr2.replace(/- Owner approval:.*$/m, '- Owner approval: pending'),
        poc,
      ),
    /owner approval/i,
  );

  assert.throws(
    () => validateCompilerSelectionGate(adr2.replace('Edge `158.0.4370.45`', 'Edge pending'), poc),
    /Edge/,
  );

  assert.throws(
    () => validateCompilerSelectionGate(adr2, poc.replace('`SIGNED OFF`', '`PENDING`')),
    /SIGNED OFF/,
  );
});
