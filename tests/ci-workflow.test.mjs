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

  // Parallel non-deploy jobs enforcement (RF-297 + RF-298: checks + sharded e2e + cross-browser-smoke + check aggregator)
  const checksJob = extractSection(normalized, /^ {2}checks:\n/m, /^ {2}[a-zA-Z0-9_-]+:\n/m);
  const e2eJob = extractSection(normalized, /^ {2}e2e:\n/m, /^ {2}[a-zA-Z0-9_-]+:\n/m);
  const crossBrowserJob = extractSection(
    normalized,
    /^ {2}cross-browser-smoke:\n/m,
    /^ {2}[a-zA-Z0-9_-]+:\n/m,
  );
  const checkJob = extractSection(normalized, /^ {2}check:\n/m, /^ {2}[a-zA-Z0-9_-]+:\n/m);
  const nonDeployJobs = [
    ['checks', checksJob],
    ['e2e', e2eJob],
    ['cross-browser-smoke', crossBrowserJob],
    ['check', checkJob],
  ];

  for (const [name, body] of nonDeployJobs) {
    assert.match(body, /^\s+timeout-minutes:\s*\d+/m, `${name} job must set timeout-minutes`);
    assert.match(
      body,
      /^ {4}permissions:\n {6}contents:\s*read\s*$/m,
      `${name} job must explicitly scope permissions to contents: read`,
    );
    assert.doesNotMatch(
      body,
      /\b(pages:\s*write|id-token:\s*write|contents:\s*write|pull-requests:\s*write)\b/,
      `${name} job must not request write permissions`,
    );
    assert.doesNotMatch(body, /\bnpm install\b/, `${name} job must never use npm install`);
  }

  // Aggregator `check` job must gate on checks, e2e, and cross-browser-smoke so required status check stays `check`
  assert.match(
    checkJob,
    /^\s+needs:\s*\[checks,\s*e2e,\s*cross-browser-smoke\]/m,
    'check aggregator job must depend on [checks, e2e, cross-browser-smoke]',
  );
  assert.match(
    crossBrowserJob,
    /browser:\s*\[firefox,\s*webkit\]/,
    'cross-browser-smoke must test firefox and webkit',
  );

  // Sharding, Playwright browser cache, and explicit worker count in e2e job
  assert.match(e2eJob, /--shard=\$\{\{\s*matrix\.shard\s*\}\}\/4/, 'e2e job must shard Playwright');
  assert.match(e2eJob, /--workers=\d+/, 'e2e job must set explicit --workers count');
  assert.match(e2eJob, /~\/\.cache\/ms-playwright/, 'e2e job must cache Playwright browsers');

  const combinedChecks = `${checksJob}\n${e2eJob}`;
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
    assert.match(combinedChecks, cmd, `CI checks/e2e jobs must execute ${cmd}`);
  }
  assert.match(
    e2eJob,
    /if:\s*failure\(\)[\s\S]*?actions\/upload-artifact@/,
    'e2e job must upload Playwright artifacts on failure',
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

  const missingPoppler = valid.replaceAll('poppler-utils', 'nothing');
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
