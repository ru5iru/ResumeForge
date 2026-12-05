import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootUrl = new URL('../', import.meta.url);
const rootPath = fileURLToPath(rootUrl);
const read = (p) => readFileSync(new URL(p, rootUrl), 'utf8');
const eslintBin = join(rootPath, 'node_modules', 'eslint', 'bin', 'eslint.js');

test('ESLint config and lint scripts are configured without Prettier conflicts', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.lint, 'eslint .');
  assert(pkg.scripts.check.includes('npm run lint'), 'check script must include npm run lint');

  const config = read('eslint.config.js');
  assert(
    config.includes('eslintConfigPrettier'),
    'eslint.config.js must apply eslint-config-prettier',
  );
  assert(config.includes('react-hooks'), 'eslint.config.js must enable react-hooks');
  assert(
    config.includes("'@typescript-eslint/no-explicit-any': 'error'"),
    'eslint.config.js must disallow explicit any',
  );
});

test('ESLint fails on a known TypeScript violation and passes on clean source', () => {
  const args = [eslintBin, '--stdin', '--stdin-filename', 'src/__lint-fixture__.ts'];

  let failed = false;
  let output = '';
  try {
    execFileSync(process.execPath, args, {
      cwd: rootPath,
      input: 'export const leaked: any = 42;\n',
      stdio: 'pipe',
      encoding: 'utf8',
    });
  } catch (err) {
    failed = err.status !== 0;
    output = `${err.stdout || ''}\n${err.stderr || ''}`;
  }
  assert.equal(failed, true, 'ESLint must exit non-zero on known no-explicit-any violation');
  assert.match(output, /no-explicit-any/);

  assert.doesNotThrow(() =>
    execFileSync(process.execPath, args, {
      cwd: rootPath,
      input: 'export function double(value: number): number {\n  return value * 2;\n}\n',
      stdio: 'pipe',
      encoding: 'utf8',
    }),
  );
});
