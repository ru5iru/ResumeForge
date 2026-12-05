import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rootUrl = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, rootUrl), 'utf8');

test('Vitest config and test:unit script are configured and wired into check', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['test:unit'], 'vitest run');
  assert(
    pkg.scripts.check.includes('npm run test:unit'),
    'check script must include npm run test:unit',
  );

  const config = read('vitest.config.ts');
  assert(
    config.includes("include: ['src/**/*.test.{ts,tsx}']"),
    'vitest.config.ts must include src/**/*.test.{ts,tsx}',
  );
});
