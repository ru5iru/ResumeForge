import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TAURI_DIR = resolve(process.cwd(), 'desktop/src-tauri');

test('RF-157: Tauri Windows prototype enforces minimum capabilities, strict CSP, and zero fs/shell plugins', () => {
  const conf = JSON.parse(readFileSync(resolve(TAURI_DIR, 'tauri.conf.json'), 'utf8'));
  const cap = JSON.parse(readFileSync(resolve(TAURI_DIR, 'capabilities/default.json'), 'utf8'));
  const cargoToml = readFileSync(resolve(TAURI_DIR, 'Cargo.toml'), 'utf8');
  const mainRs = readFileSync(resolve(TAURI_DIR, 'src/main.rs'), 'utf8');

  assert.equal(conf.build.frontendDist, '../../dist');
  assert.deepEqual(conf.bundle.targets, ['nsis', 'msi']);
  assert.match(conf.app.security.csp, /connect-src 'self'/);
  assert.match(conf.app.security.csp, /'wasm-unsafe-eval'/);
  assert.match(conf.app.security.csp, /frame-ancestors 'none'/);

  // Strictly minimum capabilities: only core:default
  assert.deepEqual(cap.permissions, ['core:default']);
  assert.ok(
    !cap.permissions.some((p) => /^(fs|shell|process|http):/i.test(p)),
    'must not grant broad filesystem, shell, process, or http capabilities',
  );

  // Zero fs/shell plugins in Cargo.toml and zero custom IPC commands in main.rs
  assert.doesNotMatch(cargoToml, /tauri-plugin-(fs|shell|http|process)/i);
  assert.doesNotMatch(mainRs, /#\[tauri::command\]/);
});
