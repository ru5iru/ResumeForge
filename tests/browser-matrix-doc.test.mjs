import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const MATRIX_PATH = path.join(REPO_ROOT, 'docs', 'BROWSER_SUPPORT_MATRIX.md');

test('docs/BROWSER_SUPPORT_MATRIX.md documents Chrome/Edge Windows, Firefox browser mode, optional macOS, and unsupported features', () => {
  assert.equal(fs.existsSync(MATRIX_PATH), true, 'docs/BROWSER_SUPPORT_MATRIX.md must exist');
  const content = fs.readFileSync(MATRIX_PATH, 'utf8');

  assert.match(content, /Chrome\s*\/\s*Edge/i);
  assert.match(content, /Windows/i);
  assert.match(content, /Firefox/i);
  assert.match(content, /macOS/i);
  assert.match(content, /Unsupported/i);
  assert.match(content, /beforeinstallprompt/i);
});
