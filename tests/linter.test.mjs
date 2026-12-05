import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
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
  const workDir = mkdtempSync(join(tmpdir(), 'resumeforge-eslint-'));
  try {
    const badFile = join(workDir, 'violation.ts');
    writeFileSync(badFile, 'export const leaked: any = 42;\n');

    let failed = false;
    let output = '';
    try {
      execFileSync(
        process.execPath,
        [eslintBin, '--config', join(rootPath, 'eslint.config.js'), '--no-ignore', badFile],
        { stdio: 'pipe', encoding: 'utf8' },
      );
    } catch (err) {
      failed = err.status !== 0;
      output = `${err.stdout || ''}\n${err.stderr || ''}`;
    }
    assert.equal(failed, true, 'ESLint must exit non-zero on known no-explicit-any violation');
    assert.match(output, /no-explicit-any/);

    const cleanFile = join(workDir, 'clean.ts');
    writeFileSync(
      cleanFile,
      'export function double(value: number): number {\n  return value * 2;\n}\n',
    );
    assert.doesNotThrow(() =>
      execFileSync(
        process.execPath,
        [eslintBin, '--config', join(rootPath, 'eslint.config.js'), '--no-ignore', cleanFile],
        { stdio: 'pipe', encoding: 'utf8' },
      ),
    );
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});
