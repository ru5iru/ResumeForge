import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
test('task plan passes structural validation', () => {
  assert.match(
    execFileSync(process.execPath, ['tools/check-plan.mjs'], { cwd: root, encoding: 'utf8' }),
    /Validated \d+ tasks/,
  );
});
test('synthetic fixture includes anchors in source order', () => {
  const source = read('fixtures/sample-resume.tex');
  const expected = JSON.parse(read('fixtures/expected-text.json'));
  let pos = 0;
  for (const anchor of expected.orderedAnchors) {
    const index = source.indexOf(anchor, pos);
    assert(index >= pos, `Missing or reordered: ${anchor}`);
    pos = index + anchor.length;
  }
});
test('fixture uses escaped special characters and selectable-text configuration', () => {
  const source = read('fixtures/sample-resume.tex');
  for (const token of ['C\\#', 'R\\&D', '100\\%', '\\pdfgentounicode=1'])
    assert(source.includes(token), token);
});
test('starter package is private and exposes checks', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.private, true);
  for (const script of ['dev', 'build', 'test', 'check:plan', 'check']) assert(pkg.scripts[script]);
});
