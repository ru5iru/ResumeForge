import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rootUrl = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, rootUrl), 'utf8');

test('Playwright config, Chromium project, trace-on-failure, and test:e2e script are configured', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['test:e2e'], 'playwright test');

  const config = read('playwright.config.ts');
  assert(config.includes("testDir: './e2e'"), 'playwright.config.ts must target ./e2e');
  assert(
    config.includes("trace: 'retain-on-failure'"),
    'playwright.config.ts must retain trace on failure',
  );
  assert(config.includes("name: 'chromium'"), 'playwright.config.ts must define chromium project');
});
