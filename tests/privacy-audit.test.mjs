import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(REPO_ROOT, 'src');

function walkProductionSourceFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkProductionSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx|css|js|mjs)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|mjs)$/.test(entry.name)
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

const FORBIDDEN_PATTERNS = [
  { name: 'navigator.sendBeacon', regex: /\bnavigator\.sendBeacon\b/ },
  {
    name: 'Google Analytics / gtag',
    regex: /\b(?:google-analytics\.com|googletagmanager\.com|gtag\s*\()/i,
  },
  {
    name: 'Third-party telemetry SDK',
    regex: /\b(?:posthog|mixpanel|@sentry\/|analytics\.js|plausible\.io|datadoghq)\b/i,
  },
  {
    name: 'Remote font CDN',
    regex: /(?:fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net|cdn\.jsdelivr\.net)/i,
  },
  { name: 'console.log user content risk', regex: /\bconsole\.log\s*\(/ },
];

test('production source contains zero telemetry, remote fonts, or console.log user content leaks', () => {
  const files = [...walkProductionSourceFiles(SRC_DIR), path.join(REPO_ROOT, 'index.html')];
  assert.ok(files.length > 20, 'Expected production source files to audit');

  const violations = [];
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(REPO_ROOT, filePath);
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(content)) {
        violations.push(`${rel}: matched forbidden pattern "${rule.name}"`);
      }
    }
  }

  assert.deepEqual(violations, [], `Privacy audit violations found:\n${violations.join('\n')}`);
});
