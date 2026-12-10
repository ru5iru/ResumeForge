import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const INDEX_HTML_PATH = path.join(REPO_ROOT, 'index.html');
const HEADERS_PATH = path.join(REPO_ROOT, 'public', '_headers');

function parseCspDirectives(policy) {
  const map = new Map();
  for (const part of policy.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [directive, ...tokens] = trimmed.split(/\s+/);
    map.set(directive, tokens);
  }
  return map;
}

function assertStrictPolicy(policy, label) {
  assert.equal(/https?:\/\//i.test(policy), false, `${label}: CSP must not allow external origins`);
  assert.equal(/\*/.test(policy), false, `${label}: CSP must not contain wildcards`);

  const directives = parseCspDirectives(policy);
  assert.deepEqual(
    directives.get('default-src'),
    ["'self'"],
    `${label}: default-src must be 'self'`,
  );
  assert.deepEqual(
    directives.get('connect-src'),
    ["'self'"],
    `${label}: connect-src must be strictly 'self' to block third-party fetch/beacon`,
  );
  assert.deepEqual(
    directives.get('script-src'),
    ["'self'", "'wasm-unsafe-eval'"],
    `${label}: script-src must allow only 'self' and narrow 'wasm-unsafe-eval' (no 'unsafe-eval' or 'unsafe-inline')`,
  );
  assert.deepEqual(
    directives.get('worker-src'),
    ["'self'", 'blob:'],
    `${label}: worker-src must allow only 'self' and blob:`,
  );
  assert.deepEqual(
    directives.get('font-src'),
    ["'self'", 'data:'],
    `${label}: font-src must disallow remote fonts`,
  );
  assert.deepEqual(directives.get('object-src'), ["'none'"], `${label}: object-src must be 'none'`);
  assert.deepEqual(directives.get('base-uri'), ["'self'"], `${label}: base-uri must be 'self'`);
  assert.deepEqual(
    directives.get('form-action'),
    ["'self'"],
    `${label}: form-action must be 'self'`,
  );
}

test('index.html meta CSP and public/_headers enforce strict no-third-party-connect and narrow WASM/worker policy', () => {
  const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const metaMatch = html.match(
    /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"\s*\/>/i,
  );
  assert.ok(metaMatch && metaMatch[1], 'index.html must define a Content-Security-Policy meta tag');
  assertStrictPolicy(metaMatch[1], 'index.html');

  assert.equal(fs.existsSync(HEADERS_PATH), true, 'public/_headers must exist');
  const headers = fs.readFileSync(HEADERS_PATH, 'utf8');
  const headerCspMatch = headers.match(/Content-Security-Policy:\s*(.+)/);
  assert.ok(
    headerCspMatch && headerCspMatch[1],
    'public/_headers must define Content-Security-Policy',
  );
  assertStrictPolicy(headerCspMatch[1].trim(), 'public/_headers');
  assert.match(headerCspMatch[1], /frame-ancestors\s+'none'/);
  assert.match(headers, /Referrer-Policy:\s*no-referrer/);
  assert.match(headers, /X-Content-Type-Options:\s*nosniff/);
});
