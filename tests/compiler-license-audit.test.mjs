import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function validateCompilerLicenseAudit(adrText, thirdPartyText, pocText) {
  const adr = adrText.replaceAll('\r\n', '\n');
  const thirdParty = thirdPartyText.replaceAll('\r\n', '\n');
  const poc = pocText.replaceAll('\r\n', '\n');

  assert(
    /^- Status: Accepted$/m.test(adr),
    'ADR-0004 must be Accepted once owner approves compatible licensing',
  );
  assert(
    !/^- Owner approval:\s*pending\b/im.test(adr),
    'ADR-0004 must record explicit owner approval, not pending',
  );
  assert(
    /^- Owner approval:.*Approved by repository owner/m.test(adr),
    'ADR-0004 must state repository owner approval',
  );

  for (const required of [
    '87dfb950eb9c8e9dcd4ee2a3ac97fbbbacfc618a',
    '61b83cde2836d42cf941f6559d36c9678d52cbf2',
    'd45c17bf9e9cff60b1092024730561b51777d453',
    'AGPL-3.0',
    'LPPL-1.3c',
    'GUST Font License 1.0',
    'GPL-2.0-or-later',
    'Apache-2.0',
    '### Source-Distribution and Compliance Plan',
    'Corresponding Source',
  ]) {
    assert(adr.includes(required), `ADR-0004 missing required audit evidence: ${required}`);
  }

  for (const doc of [adr, thirdParty, poc]) {
    assert(
      !/\{\{[\s\S]*?\}\}/.test(doc),
      'License audit documentation must not contain unresolved placeholders',
    );
  }

  assert(thirdParty.includes('ADR-0004'), 'docs/THIRD_PARTY.md must reference ADR-0004');
  assert(
    thirdParty.includes('87dfb950eb9c8e9dcd4ee2a3ac97fbbbacfc618a'),
    'docs/THIRD_PARTY.md must record SwiftLaTeX commit SHA',
  );
  assert(
    thirdParty.includes('61b83cde2836d42cf941f6559d36c9678d52cbf2'),
    'docs/THIRD_PARTY.md must record BusyTeX commit SHA',
  );

  assert(
    poc.includes('approved (`AGPL-3.0`, ADR-0004)'),
    'compiler-poc.md must reflect SwiftLaTeX license approval',
  );
  assert(
    poc.includes('approved (`AGPL-3.0-or-later`, ADR-0004)'),
    'compiler-poc.md must reflect BusyTeX license approval',
  );
}

test('RF-003 compiler license audit records exact revisions, licenses, source plan, and owner approval', () => {
  const adr = read('docs/adr/0004-compiler-licensing.md');
  const thirdParty = read('docs/THIRD_PARTY.md');
  const poc = read('docs/evidence/compiler-poc.md');
  assert.doesNotThrow(() => validateCompilerLicenseAudit(adr, thirdParty, poc));
});

test('compiler license audit validator rejects unapproved ADR, missing AGPL disclosure, or missing revision SHAs', () => {
  const adr = read('docs/adr/0004-compiler-licensing.md');
  const thirdParty = read('docs/THIRD_PARTY.md');
  const poc = read('docs/evidence/compiler-poc.md');

  assert.throws(
    () =>
      validateCompilerLicenseAudit(
        adr.replace(/- Owner approval:.*$/m, '- Owner approval: pending'),
        thirdParty,
        poc,
      ),
    /owner approval/i,
  );

  assert.throws(
    () => validateCompilerLicenseAudit(adr.replaceAll('AGPL-3.0', 'MIT'), thirdParty, poc),
    /AGPL-3\.0/,
  );

  assert.throws(
    () =>
      validateCompilerLicenseAudit(
        adr,
        thirdParty.replace('87dfb950eb9c8e9dcd4ee2a3ac97fbbbacfc618a', 'unpinned'),
        poc,
      ),
    /SwiftLaTeX commit SHA/,
  );
});
