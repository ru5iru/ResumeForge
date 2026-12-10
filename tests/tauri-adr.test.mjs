import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ADR_PATH = resolve(process.cwd(), 'docs/adr/0005-native-packaging-tauri.md');

test('RF-156: Tauri ADR chooses WASM reuse, documents OS support, licenses, and threat model', () => {
  const content = readFileSync(ADR_PATH, 'utf8');

  assert.match(content, /Reuse the existing in-browser WebAssembly BusyTeX compiler/i);
  assert.match(content, /Windows 10\/11/i);
  assert.match(content, /MIT \/ Apache-2\.0/i);
  assert.match(content, /Threat Model/i);
  assert.match(content, /zero\*\* `fs:\*` capabilities/i);
  assert.match(content, /zero\*\* `shell:\*`/i);
  assert.match(content, /connect-src 'self'/i);
  assert.match(content, /tauri\.localhost/i);
});
