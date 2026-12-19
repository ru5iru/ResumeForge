import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (rel) => readFileSync(resolve(process.cwd(), rel), 'utf8');

// RF-261: contributor and release documents must describe the repository as it is now.
// Each entry is a phrase that was true at the pre-development baseline and is false today.
const STALE = [
  [/Start RF-001/i, 'tells contributors to start at RF-001'],
  [/No remote or licen[cs]e is configured/i, 'says no remote or licence exists'],
  [
    /lockfile, compiler, application functionality and hosted CI remain unverified/i,
    'calls shipped parts unverified',
  ],
  [/sole remaining release-execution step/i, 'calls tagging pending'],
  [/awaits PR review, green CI on `main`/i, 'calls tagging pending'],
  [/Do not tag a public release until/i, 'blocks a release that already exists'],
  [/Release tagging stays blocked/i, 'blocks a release that already exists'],
  [/Each bullet field is a single line/i, 'describes the pre-RF-255 bullet field'],
  [/does not yet set its Title and Author/i, 'describes the pre-RF-258 PDF'],
];

for (const file of ['CONTRIBUTING.md', 'docs/RELEASE_CHECKLIST.md', 'docs/USER_GUIDE.md']) {
  test(`RF-261: ${file} has no stale baseline statements`, () => {
    const content = read(file);
    for (const [pattern, why] of STALE) {
      assert.doesNotMatch(content, pattern, `${file} ${why}`);
    }
  });
}

test('RF-261: the release checklist records that tag v0.1.0 exists', () => {
  const content = read('docs/RELEASE_CHECKLIST.md');
  assert.match(content, /`v0\.1\.0` exists/);
  assert.match(content, /\[x\] PR merged with green GitHub Actions CI/);
});

test('RF-261: CONTRIBUTING points at the real backlog, remote and licence', () => {
  const content = read('CONTRIBUTING.md');
  assert.match(content, /github\.com\/ru5iru\/ResumeForge/);
  assert.match(content, /AGPL-3\.0-or-later/);
  assert.match(content, /first eligible `TODO` task/);
});
