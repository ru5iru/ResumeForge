#!/usr/bin/env node
// RF-264: reports what is inside the entry chunk and how much room is left under the entry
// budget. It builds into a temporary directory (the real dist/ is never touched), reads
// Rollup's per-module rendered sizes, and prints a deterministic report. No dependency is added:
// it uses the Vite that is already installed.
//
//   node tools/bundle-report.mjs                 full report
//   node tools/bundle-report.mjs --headroom-only one line, for CI logs
//   node tools/bundle-report.mjs --json          machine-readable output
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const BUDGETS_PATH = join(REPO_ROOT, 'docs', 'PERFORMANCE_BUDGETS.json');

/** Bytes left under the limit; negative when over. `status` is the policy tier (see the docs). */
export function computeHeadroom(entryBytes, limitBytes, { warnBelowBytes = 2048 } = {}) {
  if (!Number.isFinite(entryBytes) || !Number.isFinite(limitBytes) || limitBytes <= 0) {
    throw new Error('entryBytes and limitBytes must be finite numbers, and limitBytes positive.');
  }
  const remaining = limitBytes - entryBytes;
  const status = remaining < 0 ? 'over' : remaining < warnBelowBytes ? 'low' : 'ok';
  return {
    entryBytes,
    limitBytes,
    remaining,
    percentUsed: round1((entryBytes / limitBytes) * 100),
    status,
  };
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

/** Package name for a node_modules path, including scopes; undefined for app code. */
export function packageOf(moduleId) {
  const normalized = moduleId.split(sep).join('/').replace(/\0/g, '');
  const marker = 'node_modules/';
  const at = normalized.lastIndexOf(marker);
  if (at === -1) return undefined;
  const rest = normalized.slice(at + marker.length).split('/');
  return rest[0].startsWith('@') ? `${rest[0]}/${rest[1]}` : rest[0];
}

/** Groups module sizes: one group per npm package, one per two-level app folder. */
export function groupModules(modules, root = REPO_ROOT) {
  const groups = new Map();
  for (const [id, info] of Object.entries(modules)) {
    const size = info.renderedLength;
    if (!size) continue;
    const pkg = packageOf(id);
    let name;
    if (pkg) {
      name = `npm: ${pkg}`;
    } else if (id.startsWith('\0')) {
      name = 'other: virtual modules';
    } else {
      const rel = relative(root, id.replace(/\0/g, '')).split(sep).join('/');
      const parts = rel.split('/');
      name =
        parts[0] === 'src'
          ? `app: ${parts.slice(0, Math.min(3, parts.length - 1)).join('/')}`
          : `other: ${parts[0]}`;
    }
    groups.set(name, (groups.get(name) ?? 0) + size);
  }
  return [...groups.entries()]
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
}

export function largestModules(modules, count, root = REPO_ROOT) {
  return Object.entries(modules)
    .filter(([, info]) => info.renderedLength > 0)
    .map(([id, info]) => ({
      name: packageOf(id)
        ? `npm: ${id.split(sep).join('/').split('node_modules/').pop()}`
        : relative(root, id.replace(/\0/g, '')).split(sep).join('/'),
      bytes: info.renderedLength,
    }))
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
    .slice(0, count);
}

/**
 * Lazy-load candidates found by the RF-264 audit. A module belongs to a candidate when its path
 * contains one of the fragments. `effort` says what moving it would take; it is advice, not a
 * measurement.
 */
export const LAZY_LOAD_CANDIDATES = [
  {
    name: 'Offline readiness, update banner and compiler asset loader',
    fragments: [
      'src/modules/offline/',
      'src/components/offline/',
      'src/modules/compiler/assetLoader.ts',
    ],
    effort:
      'Load after first paint from AppLayout (dynamic import); keep service worker registration eager.',
  },
  {
    name: 'Dashboard dialogs, create form, backup and storage notices',
    fragments: [
      'src/components/dashboard/DeleteResumeDialog.tsx',
      'src/components/dashboard/RenameResumeDialog.tsx',
      'src/components/dashboard/CreateResumeForm.tsx',
      'src/components/dashboard/singleResumeBackupAction.ts',
      'src/modules/backup/backupEnvelope.ts',
      'src/modules/storage/quotaRecovery.ts',
      'src/components/storage/BlockedStorageNotice.tsx',
    ],
    effort: 'Dialogs and the backup action only run on a click; wrap them in React.lazy.',
  },
  {
    name: 'Version and custom-source repositories (editor-only)',
    fragments: [
      'src/modules/storage/versionRepository.ts',
      'src/modules/storage/sourceOverrideRepository.ts',
    ],
    effort:
      'Also reached by singleResumeBackupAction.ts, so move that action out of the entry first (previous candidate), then import these two directly so only the editor chunk holds them.',
  },
  {
    name: 'zod JSON-schema converter (never called by the app)',
    fragments: [
      'zod/v4/core/to-json-schema.js',
      'zod/v4/core/json-schema-processors.js',
      'zod/v4/core/json-schema-generator.js',
    ],
    effort:
      'Not a lazy load: every zod 4 classic schema carries toJSONSchema(), so only a move to zod/mini removes it. Large change; owner decision.',
  },
];

export function candidateEstimates(modules, ratio, candidates = LAZY_LOAD_CANDIDATES) {
  return candidates
    .map((candidate) => {
      const bytes = Object.entries(modules)
        .filter(([id]) =>
          candidate.fragments.some((fragment) => id.split(sep).join('/').includes(fragment)),
        )
        .reduce((sum, [, info]) => sum + info.renderedLength, 0);
      return {
        name: candidate.name,
        renderedBytes: bytes,
        estimatedMinifiedBytes: Math.round(bytes * ratio),
        effort: candidate.effort,
      };
    })
    .sort((a, b) => b.renderedBytes - a.renderedBytes || a.name.localeCompare(b.name));
}

export function formatReport({
  entryFile,
  headroom,
  groups,
  modules,
  totalRendered,
  ratio,
  candidates,
}) {
  const kb = (bytes) => `${(bytes / 1000).toFixed(1)} kB`;
  const lines = [];
  lines.push(`Entry chunk: ${entryFile}`);
  lines.push(
    `Entry size: ${headroom.entryBytes} B of ${headroom.limitBytes} B (${headroom.percentUsed}%), headroom ${headroom.remaining} B [${headroom.status}]`,
  );
  lines.push(`Rendered module total (before minification): ${totalRendered} B`);
  lines.push('');
  lines.push('Largest groups in the entry chunk (rendered bytes, before minification):');
  for (const g of groups.slice(0, 15))
    lines.push(`  ${String(g.bytes).padStart(8)}  ${kb(g.bytes).padStart(9)}  ${g.name}`);
  lines.push('');
  lines.push('Largest single modules:');
  for (const m of modules)
    lines.push(`  ${String(m.bytes).padStart(8)}  ${kb(m.bytes).padStart(9)}  ${m.name}`);
  lines.push('');
  lines.push(
    `Lazy-load candidates (estimate = rendered bytes x ${ratio.toFixed(3)}, the entry chunk's minified-to-rendered ratio):`,
  );
  for (const c of candidates) {
    lines.push(
      `  ~${String(c.estimatedMinifiedBytes).padStart(6)} B  (${c.renderedBytes} B rendered)  ${c.name}`,
    );
    lines.push(`      ${c.effort}`);
  }
  return lines.join('\n');
}

export function headroomLine(headroom) {
  return `Entry bundle headroom: ${headroom.remaining} B (${headroom.entryBytes} of ${headroom.limitBytes} B, ${headroom.percentUsed}% used) [${headroom.status}]`;
}

async function buildEntryChunk() {
  const { build } = await import('vite');
  const outDir = mkdtempSync(join(tmpdir(), 'rf-bundle-report-'));
  let captured;
  const capture = {
    name: 'rf-bundle-report',
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find((item) => item.type === 'chunk' && item.isEntry);
      if (!entry) throw new Error('The build produced no entry chunk.');
      captured = { fileName: entry.fileName, modules: entry.modules };
    },
  };
  try {
    await build({
      root: REPO_ROOT,
      logLevel: 'silent',
      plugins: [capture],
      build: { outDir, emptyOutDir: true, reportCompressedSize: false },
    });
    // The size on disk is what the budget test measures; chunk.code is not final at this point.
    captured.bytes = statSync(join(outDir, captured.fileName)).size;
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
  return captured;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const budgets = JSON.parse(readFileSync(BUDGETS_PATH, 'utf8')).budgets;
  const entry = await buildEntryChunk();
  const entryBytes = entry.bytes;
  const headroom = computeHeadroom(entryBytes, budgets.maxEntryJsBytes);
  if (args.has('--headroom-only')) {
    console.log(headroomLine(headroom));
  } else {
    const groups = groupModules(entry.modules);
    const modules = largestModules(entry.modules, 15);
    const totalRendered = Object.values(entry.modules).reduce(
      (sum, m) => sum + m.renderedLength,
      0,
    );
    const ratio = entryBytes / totalRendered;
    const candidates = candidateEstimates(entry.modules, ratio);
    const report = {
      entryFile: entry.fileName.replace(/-[A-Za-z0-9_-]{8}\.js$/, '-[hash].js'),
      headroom,
      groups,
      modules,
      totalRendered,
      ratio,
      candidates,
    };
    console.log(args.has('--json') ? JSON.stringify(report, null, 2) : formatReport(report));
  }
  if (headroom.status === 'over') process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
