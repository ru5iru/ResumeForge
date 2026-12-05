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
const prettierBin = join(rootPath, 'node_modules', 'prettier', 'bin', 'prettier.cjs');

test('Prettier config, ignore rules, and npm scripts are configured', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.format, 'prettier --write .');
  assert.equal(pkg.scripts['format:check'], 'prettier --check .');
  assert(
    pkg.scripts.check.includes('npm run format:check'),
    'check script must include format:check',
  );

  const config = JSON.parse(read('.prettierrc.json'));
  assert.equal(config.endOfLine, 'lf');
  assert.equal(config.singleQuote, true);

  const ignore = read('.prettierignore');
  for (const entry of [
    'package-lock.json',
    'docs/',
    'fixtures/',
    'experiments/compiler/*/vendor/',
  ]) {
    assert(ignore.includes(entry), `.prettierignore must exclude ${entry}`);
  }
});

test('Prettier check detects an intentionally unformatted fixture and accepts a formatted one', () => {
  const workDir = mkdtempSync(join(tmpdir(), 'resumeforge-prettier-'));
  try {
    const unformattedFile = join(workDir, 'unformatted.ts');
    writeFileSync(
      unformattedFile,
      'const   a=1;export function  add( x:number,y:number ){return   x+y}\n',
    );

    let failed = false;
    try {
      execFileSync(
        process.execPath,
        [prettierBin, '--config', join(rootPath, '.prettierrc.json'), '--check', unformattedFile],
        {
          stdio: 'pipe',
        },
      );
    } catch (err) {
      failed = err.status !== 0;
    }
    assert.equal(
      failed,
      true,
      'Prettier --check must exit non-zero on intentionally unformatted fixture',
    );

    const formattedFile = join(workDir, 'formatted.ts');
    writeFileSync(
      formattedFile,
      'export function add(x: number, y: number): number {\n  return x + y;\n}\n',
    );
    assert.doesNotThrow(() =>
      execFileSync(
        process.execPath,
        [prettierBin, '--config', join(rootPath, '.prettierrc.json'), '--check', formattedFile],
        {
          stdio: 'pipe',
        },
      ),
    );
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});
