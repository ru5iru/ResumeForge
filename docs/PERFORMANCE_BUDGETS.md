# Performance budgets and entry-bundle headroom

The limits themselves live in [`PERFORMANCE_BUDGETS.json`](PERFORMANCE_BUDGETS.json) and are enforced by `tests/performance-budgets.test.mjs` against `dist/`. This page explains the one that matters most day to day, the **entry script limit** (`maxEntryJsBytes`, 563,200 B), and how to keep it healthy. The audit behind it is task `RF-264`.

## Measure it

```sh
npm run bundle:report                       # full report: groups, largest modules, lazy-load candidates
npm run bundle:report -- --headroom-only    # one line, also printed by CI after the build
npm run bundle:report -- --json             # the same data for scripts
```

`tools/bundle-report.mjs` builds into a temporary directory (your `dist/` is not touched), reads Rollup's per-module sizes for the entry chunk and takes the entry size from the file on disk, so it agrees with the budget test to the byte. It adds no dependency. Module sizes are "rendered" sizes, before minification; the report multiplies them by the entry chunk's own minified-to-rendered ratio to give an estimate, which is labelled as one.

## Headroom policy

| Status | Remaining under the limit | What it means |
|---|---|---|
| `ok` | 2,048 B or more | Normal. |
| `low` | 0 to 2,047 B | A change that adds code to the entry must pay for it in the same pull request by moving at least as many bytes out of the entry (lazy load). |
| `over` | below 0 | The build gate fails (`tests/performance-budgets.test.mjs`) and so does `npm run bundle:report`. |

Rules:

1. New features load lazily. Anything that is not needed to paint the Dashboard goes into its own chunk (`React.lazy` or a dynamic `import()`), as the editor, import, templates and settings pages already do (`src/app/routes.tsx`).
2. A pull request that touches the entry reports the headroom before and after in its description. CI prints the figure on every run.
3. The limit is raised only by the owner, with a dated entry in `ownerWaivers` in `PERFORMANCE_BUDGETS.json`, and only after the lazy-load candidates below have been tried or rejected with a reason.

## Audit findings (2026-12-19, after RF-263)

Entry script (audit at RF-264; after RF-308 it is 543,027 B, headroom 20,173 B): 561,665 B of 563,200 B, headroom 1,535 B, so the status is `low`. (RF-262 and RF-263 together cost 96 B; the earlier figure was 561,569 B.) Of the 1,538,093 B of module source in the entry, almost all is libraries:

| Group | Rendered | Notes |
|---|---|---|
| `react-dom` | 653,699 B | Required. |
| `dexie` | 289,030 B | Needed by the Dashboard's resume list; cannot be deferred without a loading state for the first screen. |
| `zod` | 239,394 B | Used for storage validation. |
| `react-router` | 116,795 B | Required. |
| App code (`src/`) | about 190 kB | Largest: `modules/storage` 44 kB, `app` 43 kB, `components/dashboard` 31 kB, `modules/core` 30 kB. |

Largest single entry modules: `react-dom-client.production.js` 644.6 kB, `dexie.js` 288.3 kB, `zod/v4/core/schemas.js` 61.1 kB, `zod/v4/classic/schemas.js` 29.8 kB, `zod/v4/core/to-json-schema.js` 28.5 kB, `react-router/.../hooks.js` 28.5 kB.

### Lazy-load candidates

Estimates are rendered bytes multiplied by 0.365. They are estimates until a change is built and measured.

| # | Candidate | Rendered | Estimated entry saving | Effort and risk |
|---|---|---|---|---|
| 1 | Offline readiness, update banner and compiler asset loader (`src/modules/offline/`, `src/components/offline/`, `src/modules/compiler/assetLoader.ts`) | 34,056 B | about 12,400 B | **Done in RF-308** (about 19,000 B recovered; entry headroom 20,173 B). The offline module loads by dynamic import at window load, the update banner and dashboard indicator are lazy `OptionalRegion`s, and a failed chunk hides the widget instead of showing the error screen. About 577 B of residue remains. |
| 2 | Dashboard dialogs, create form, single-resume backup action, backup envelope, quota recovery and blocked-storage notice | 18,367 B | about 6,700 B | They only run on a click. Wrap in `React.lazy`; check focus return and the `RF-254` Undo behaviour. |
| 3 | Version and custom-source repositories (`versionRepository.ts`, `sourceOverrideRepository.ts`) | 12,939 B | about 4,700 B | Also reached by `singleResumeBackupAction.ts`, so only after candidate 2; then import them directly instead of through the `modules/storage` barrel. |
| 4 | zod JSON-schema converter (`to-json-schema.js`, `json-schema-processors.js`, `json-schema-generator.js`) | 47,320 B | about 17,300 B | Not a lazy load: every zod 4 classic schema carries `toJSONSchema()`, so only a move to `zod/mini` removes it. Large change to 14 files; owner decision. |

Candidates 1 to 3 together should recover roughly 23,800 B (about 4.2% of the limit) without new dependencies, which is enough that raising the limit is not needed yet. They are proposals only: no application code changed in `RF-264`. The owner can schedule them as a follow-up task.

## Other budgets

See `PERFORMANCE_BUDGETS.json` for index.html, total JS and CSS gzip, PWA icons, template previews, cold shell load, warm compile time and heap. The documented waivers there record who approved each increase.
