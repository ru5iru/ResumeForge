import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeStats } from '../experiments/compiler/busytex/spike/run-benchmark-cancel.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('computeStats computes exact min, median, and max for odd and even sample arrays', () => {
  const odd = computeStats([2143, 1945, 1880, 2221, 3195]);
  assert.equal(odd.count, 5);
  assert.equal(odd.min, 1880);
  assert.equal(odd.median, 2143);
  assert.equal(odd.max, 3195);

  const even = computeStats([3000, 1000, 4000, 2000]);
  assert.equal(even.count, 4);
  assert.equal(even.min, 1000);
  assert.equal(even.median, 2500);
  assert.equal(even.max, 4000);
});

test('computeStats rejects empty or non-array inputs', () => {
  assert.throws(() => computeStats([]), /non-empty/);
  assert.throws(() => computeStats(null), /non-empty/);
});

test('runaway.tex is a synthetic non-terminating TeX loop fixture', () => {
  const tex = read('experiments/compiler/busytex/spike/runaway.tex');
  assert(tex.includes('\\loop'), 'runaway.tex must contain a TeX \\loop');
  assert(tex.includes('\\repeat'), 'runaway.tex must contain a TeX \\repeat');
  assert(tex.includes('\\iftrue'), 'runaway.tex must be intentionally non-terminating');
});
