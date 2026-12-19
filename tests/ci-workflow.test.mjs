import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rootUrl = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, rootUrl), 'utf8');

function extractSection(text, startPattern, endPattern) {
  const startMatch = text.match(startPattern);
  assert(startMatch, `Missing section matching ${startPattern}`);
  const afterStart = text.slice(startMatch.index);
  if (!endPattern) return afterStart;
  const endMatch = afterStart.slice(startMatch[0].length).match(endPattern);
  return endMatch ? afterStart.slice(0, startMatch[0].length + endMatch.index) : afterStart;
}

function validateEnforcedCiWorkflow(workflowText) {
  const normalized = workflowText.replace(/\r\n/g, '\n');

  // Trigger coverage
  assert.match(normalized, /^on:\n[\s\S]*?\bpull_request:/m, 'CI must trigger on pull_request');
  assert.match(normalized, /^on:\n[\s\S]*?\bpush:/m, 'CI must trigger on push');

  // Minimal top-level permissions
  const topPerms = extractSection(normalized, /^permissions:\n/m, /^\S/m);
  assert.match(
    topPerms,
    /^\s+contents:\s*read\s*$/m,
    'Top-level permissions must set contents: read',
  );
  assert.doesNotMatch(
    topPerms,
    /\b(write-all|contents:\s*write|pull-requests:\s*write|checks:\s*write|issues:\s*write|pages:\s*write|id-token:\s*write)\b/,
    'Top-level permissions must remain read-only',
  );

  // Check job enforcement and minimal permissions
  const checkJob = extractSection(normalized, /^ {2}check:\n/m, /^ {2}[a-zA-Z0-9_-]+:\n/m);
  assert.match(checkJob, /^\s+timeout-minutes:\s*\d+/m, 'check job must set timeout-minutes');
  assert.match(
    checkJob,
    /^ {4}permissions:\n {6}contents:\s*read\s*$/m,
    'check job must explicitly scope permissions to contents: read',
  );
  assert.doesNotMatch(
    checkJob,
    /\b(pages:\s*write|id-token:\s*write|contents:\s*write|pull-requests:\s*write)\b/,
    'check job must not request write permissions',
  );

  const requiredCommands = [
    /\bnpm ci\b/,
    /\bnpm run check:plan\b/,
    /\bnpm run format:check\b/,
    /\bnpm run lint\b/,
    /\bnpm run typecheck\b/,
    /\bnpm test\b/,
    /\bnpm run test:unit\b/,
    /\bnpm run build\b/,
    /\bnpm run bundle:report -- --headroom-only\b/,
    /\bnpx playwright install --with-deps chromium\b/,
    /\bnpm run test:e2e\b/,
    /\bnpm run test:smoke\b/,
    /\bpoppler-utils\b/,
    /REQUIRE_POPPLER:\s*'1'/,
  ];

  for (const cmd of requiredCommands) {
    assert.match(checkJob, cmd, `check job must execute ${cmd}`);
  }
  assert.doesNotMatch(checkJob, /\bnpm install\b/, 'check job must never use npm install');
  assert.match(
    checkJob,
    /if:\s*failure\(\)[\s\S]*?actions\/upload-artifact@/,
    'check job must upload Playwright artifacts on failure',
  );

  // Deploy job isolation
  const deployJob = extractSection(normalized, /^ {2}deploy:\n/m, null);
  assert.match(deployJob, /^\s+needs:\s*check\b/m, 'deploy job must depend on check');
  assert.match(
    deployJob,
    /github\.ref == 'refs\/heads\/main'/,
    'deploy job must be restricted to refs/heads/main',
  );
}

test('CI workflow enforces lockfile, format, lint, typecheck, tests, unit, build, E2E with minimal permissions', () => {
  const workflow = read('.github/workflows/ci.yml');
  assert.doesNotThrow(() => validateEnforcedCiWorkflow(workflow));
});

test('CI workflow validator rejects missing E2E/typecheck steps or elevated write permissions', () => {
  const valid = read('.github/workflows/ci.yml');

  const missingE2e = valid.replace('npm run test:e2e', 'echo skipped');
  assert.throws(() => validateEnforcedCiWorkflow(missingE2e), /test:e2e/);

  const missingPoppler = valid.replace('poppler-utils', 'nothing');
  assert.throws(() => validateEnforcedCiWorkflow(missingPoppler), /poppler-utils/);

  const missingSmoke = valid.replace('npm run test:smoke', 'echo skipped');
  assert.throws(() => validateEnforcedCiWorkflow(missingSmoke), /test:smoke/);

  const missingTypecheck = valid.replace('npm run typecheck', 'echo skipped');
  assert.throws(() => validateEnforcedCiWorkflow(missingTypecheck), /typecheck/);

  const elevatedTop = valid.replace(
    'permissions:\n  contents: read',
    'permissions:\n  contents: write',
  );
  assert.throws(() => validateEnforcedCiWorkflow(elevatedTop), /contents: read|read-only/);

  const elevatedCheck = valid.replace(
    '    permissions:\n      contents: read',
    '    permissions:\n      contents: read\n      pages: write',
  );
  assert.throws(() => validateEnforcedCiWorkflow(elevatedCheck), /write permissions/);
});
