import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CHECKLIST_PATH = resolve(process.cwd(), 'docs/RELEASE_CHECKLIST.md');

test('RF-154: release checklist references required evidence, sign-offs, and artifacts', () => {
  const content = readFileSync(CHECKLIST_PATH, 'utf8');

  const requiredFiles = [
    'docs/adr/0004-compiler-licensing.md',
    'docs/adr/0002-compiler-selection.md',
    'THIRD_PARTY_NOTICES.md',
    'docs/PERFORMANCE_BUDGETS.json',
    'docs/BROWSER_SUPPORT_MATRIX.md',
    'docs/USER_GUIDE.md',
    'docs/DEPLOYMENT_RUNBOOK.md',
  ];

  for (const relPath of requiredFiles) {
    assert.ok(content.includes(relPath), `RELEASE_CHECKLIST.md must reference ${relPath}`);
    assert.ok(
      existsSync(resolve(process.cwd(), relPath)),
      `Referenced release artifact ${relPath} must exist on disk`,
    );
  }

  assert.match(
    content,
    /Pending blocking MVP tasks:\*\*\s*\*\*0\*\*/i,
    'must confirm zero pending blocking MVP tasks',
  );
  assert.match(content, /RF-155/i, 'must identify RF-155 as the next release-tagging step');
});
