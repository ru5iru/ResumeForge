import assert from 'node:assert/strict';
import test from 'node:test';
import {
  candidateEstimates,
  computeHeadroom,
  formatReport,
  groupModules,
  headroomLine,
  largestModules,
  packageOf,
} from '../tools/bundle-report.mjs';

const ROOT = '/repo';
const modules = {
  '/repo/node_modules/react-dom/cjs/react-dom-client.production.js': { renderedLength: 600 },
  '/repo/node_modules/@scope/pkg/index.js': { renderedLength: 50 },
  '/repo/node_modules/zod/v4/core/to-json-schema.js': { renderedLength: 40 },
  '/repo/src/modules/offline/offlineSetup.ts': { renderedLength: 30 },
  '/repo/src/modules/offline/appUpdateStore.ts': { renderedLength: 20 },
  '/repo/src/app/routes.tsx': { renderedLength: 100 },
  '/repo/src/app/empty.ts': { renderedLength: 0 },
  '\0vite/preload-helper.js': { renderedLength: 10 },
};

test('RF-264: headroom is limit minus size, with ok, low and over tiers', () => {
  assert.deepEqual(computeHeadroom(561665, 563200), {
    entryBytes: 561665,
    limitBytes: 563200,
    remaining: 1535,
    percentUsed: 99.7,
    status: 'low',
  });
  assert.equal(computeHeadroom(500000, 563200).status, 'ok');
  assert.equal(computeHeadroom(563200, 563200).remaining, 0);
  assert.equal(computeHeadroom(563200, 563200).status, 'low');
  const over = computeHeadroom(563201, 563200);
  assert.equal(over.remaining, -1);
  assert.equal(over.status, 'over');
  assert.equal(computeHeadroom(561000, 563200, { warnBelowBytes: 1000 }).status, 'ok');
});

test('RF-264: headroom rejects values that cannot be compared', () => {
  assert.throws(() => computeHeadroom(Number.NaN, 100), /finite/);
  assert.throws(() => computeHeadroom(10, 0), /positive/);
  assert.throws(() => computeHeadroom(10, Number.POSITIVE_INFINITY), /finite/);
});

test('RF-264: packageOf handles scopes, nested node_modules and app code', () => {
  assert.equal(packageOf('/repo/node_modules/react-dom/x.js'), 'react-dom');
  assert.equal(packageOf('/repo/node_modules/@scope/pkg/index.js'), '@scope/pkg');
  assert.equal(packageOf('/repo/node_modules/a/node_modules/b/index.js'), 'b');
  assert.equal(packageOf('/repo/src/app/routes.tsx'), undefined);
});

test('RF-264: groups sum by package and app folder, largest first, zero-size modules skipped', () => {
  const groups = groupModules(modules, ROOT);
  assert.deepEqual(groups[0], { name: 'npm: react-dom', bytes: 600 });
  assert.deepEqual(
    groups.map((g) => g.name),
    [
      'npm: react-dom',
      'app: src/app',
      'app: src/modules/offline',
      'npm: @scope/pkg',
      'npm: zod',
      'other: virtual modules',
    ].filter((name) => groups.some((g) => g.name === name)),
  );
  assert.equal(groups.find((g) => g.name === 'app: src/modules/offline').bytes, 50);
  assert.equal(
    groups.some((g) => g.bytes === 0),
    false,
  );
});

test('RF-264: largestModules is sorted, capped, and deterministic on ties', () => {
  const top = largestModules(
    {
      '/repo/src/b.ts': { renderedLength: 5 },
      '/repo/src/a.ts': { renderedLength: 5 },
      '/repo/src/c.ts': { renderedLength: 9 },
    },
    2,
    ROOT,
  );
  assert.deepEqual(top, [
    { name: 'src/c.ts', bytes: 9 },
    { name: 'src/a.ts', bytes: 5 },
  ]);
});

test('RF-264: candidates add up the modules they match and scale by the ratio', () => {
  const candidates = candidateEstimates(modules, 0.5, [
    { name: 'Offline', fragments: ['src/modules/offline/'], effort: 'lazy' },
    { name: 'Schema', fragments: ['zod/v4/core/to-json-schema.js'], effort: 'n/a' },
    { name: 'Nothing', fragments: ['does/not/exist'], effort: '-' },
  ]);
  assert.deepEqual(
    candidates.map((c) => [c.name, c.renderedBytes, c.estimatedMinifiedBytes]),
    [
      ['Offline', 50, 25],
      ['Schema', 40, 20],
      ['Nothing', 0, 0],
    ],
  );
});

test('RF-264: the report is deterministic and names the largest modules and candidates', () => {
  const input = {
    entryFile: 'assets/index-[hash].js',
    headroom: computeHeadroom(1000, 10000),
    groups: groupModules(modules, ROOT),
    modules: largestModules(modules, 3, ROOT),
    totalRendered: 850,
    ratio: 1000 / 850,
    candidates: candidateEstimates(modules, 1000 / 850),
  };
  const first = formatReport(input);
  assert.equal(formatReport(input), first);
  assert.match(first, /Entry size: 1000 B of 10000 B \(10%\), headroom 9000 B \[ok\]/);
  assert.match(first, /npm: react-dom\/cjs\/react-dom-client\.production\.js/);
  assert.match(first, /Lazy-load candidates/);
  assert.match(first, /Offline readiness, update banner and compiler asset loader/);
  assert.equal(
    headroomLine(input.headroom),
    'Entry bundle headroom: 9000 B (1000 of 10000 B, 10% used) [ok]',
  );
});

test('RF-264: the budget page documents the headroom tiers the tool uses', async () => {
  const { readFileSync } = await import('node:fs');
  const doc = readFileSync(new URL('../docs/PERFORMANCE_BUDGETS.md', import.meta.url), 'utf8');
  for (const word of ['`ok`', '`low`', '`over`', '2,048 B', 'npm run bundle:report']) {
    assert.ok(doc.includes(word), `PERFORMANCE_BUDGETS.md must mention ${word}`);
  }
  // The tier boundary in the document is the tool's default.
  assert.equal(computeHeadroom(563200 - 2048, 563200).status, 'ok');
  assert.equal(computeHeadroom(563200 - 2047, 563200).status, 'low');
});
