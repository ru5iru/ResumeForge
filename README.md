# ResumeForge

Local-first, deterministic ATS-friendly LaTeX resume builder running in your web browser. No backend, AI, user accounts, telemetry, or cloud storage.

**Status:** Active development (`v0.1.0` baseline with post-audit fixes in progress; see [AUDIT_FIX_PLAN.md](docs/AUDIT_FIX_PLAN.md)). The built application currently provides local IndexedDB resume storage, deterministic raw-text and `.txt` import with review, structured and custom LaTeX editing with a divergence guard, four ATS-oriented LaTeX templates, local ASCII PDF preview/export (with character-loss protection), `.tex` export, PDF.js technical ATS readability checks, and full-workspace JSON backup/restore.

## Quick start

Use Node.js 22.12+ (22.x recommended), npm 10+, and Git. From this directory:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite (`http://127.0.0.1:5173`). Do not open `index.html` directly with `file://`.

```sh
npm run check:plan   # validate docs/TASKS.json, roadmap, and task records
npm test             # node:test repository and contract checks
npm run test:unit    # Vitest unit and component tests
npm run check        # plan + format + lint + test + test:unit + production build
npm run test:e2e     # Playwright Chromium end-to-end suite
npm run preview      # serve the production build locally
```

Optional native fixture smoke test (Linux/WSL with pdfLaTeX, Latin Modern, and Poppler installed): `bash tools/native-fixture-smoke.sh`. This is not browser-compiler evidence.

## Known issues

The following gaps were identified during the 2026-12-11 production-build audits and are tracked in [docs/AUDIT_FIX_PLAN.md](docs/AUDIT_FIX_PLAN.md):

- **Interim local PDF generator (not BusyTeX WASM yet):** PDF preview and export currently use a browser-local deterministic ASCII PDF generator rather than the BusyTeX WebAssembly engine approved in ADR-0002. Characters it cannot encode (such as `é`, `€`, or Sinhala) are blocked with an explicit alert naming them rather than silently dropped; `.tex` export preserves full Unicode text. Full BusyTeX compilation is scheduled in `RF-197`–`RF-200`.
- **Offline mode, install icons, and update banner not active yet:** Although Service Worker and precache modules exist in `src/modules/offline/`, the Service Worker is not yet registered at startup and hashed JS/CSS bundles are not precached (`RF-203`–`RF-205`). The status indicator reports **Not available offline yet** until those tasks ship.
- **No single-resume backup or version-history UI yet:** Settings currently exposes **Export full backup** and **Restore from backup** for the whole workspace. Single-resume backup export (`RF-206`) and version-history restore (`RF-207`) are not wired into the UI yet.
- **Manual section saves required:** Structured section forms currently persist when you click their Save button; automatic debounced autosave and custom LaTeX draft recovery are scheduled in `RF-192`–`RF-193`.
- **Limited compiler diagnostics:** Diagnostics currently report syntax, sandbox (`\write18`/path traversal), and unencodable-character errors; full TeX engine logs arrive with BusyTeX in `RF-199`.

## Agent-driven implementation — start here

Read [AGENTS.md](AGENTS.md) and [SKILL.md](SKILL.md). The reusable skill is also installed in `.agents/skills/resumeforge-task/` for compatible coding agents. Check `docs/TASKS.json` for current task states and [docs/AUDIT_FIX_PLAN.md](docs/AUDIT_FIX_PLAN.md) for post-audit work. One task branch and one engineering record per task; see [development workflow](docs/DEVELOPMENT_WORKFLOW.md), [Git conventions](docs/GIT_WORKFLOW.md), [engineering standards](docs/ENGINEERING_STANDARDS.md), and [learning-record instructions](docs/TASK_DOCUMENTATION.md).

## Hosted development preview

The preview address is [ru5iru.github.io/ResumeForge](https://ru5iru.github.io/ResumeForge/). Pushes or reviewed merges into `main` run `npm ci` and `npm run check`, then publish the checked `dist/` artifact. Failed checks retain the last successful deployment. Task branches and pull requests run checks without publishing.

See the [Pages preview runbook](docs/RELEASE.md#github-pages-development-preview) for repository settings, verification, retries, and rollback.

## Product documentation

1. [Project specification](docs/PROJECT_SPECIFICATION.md) — scope, behaviors, and acceptance.
2. [Architecture](docs/ARCHITECTURE.md) — module boundaries, data flow, stack, and storage.
3. [End-user guide](docs/USER_GUIDE.md) — current capabilities and known issues.
4. [Post-audit fix plan](docs/AUDIT_FIX_PLAN.md) — file-level plan for `RF-187`–`RF-239`.
5. [Implementation roadmap](docs/IMPLEMENTATION_ROADMAP.md) and [machine-readable tasks](docs/TASKS.json).
6. [Data model](docs/DATA_MODEL.md), [interface contracts](docs/INTERFACE_CONTRACTS.md), and [template guide](docs/TEMPLATE_GUIDE.md).
7. [ATS validation](docs/ATS_VALIDATION.md), [security/privacy](docs/SECURITY_PRIVACY.md), and [testing](docs/TEST_STRATEGY.md).
8. [Contributor guide](CONTRIBUTING.md), [coding-agent instructions](AGENTS.md), [release guide](docs/RELEASE.md), and [ADRs](docs/adr/0001-local-first.md).

## Repository map

```text
src/app/                  React router, layout shell, and route views
src/components/           UI primitives, dashboard, import, editor, preview, source, storage
src/modules/              Domain schemas, Dexie storage, parser, templates, compiler, validation, offline
src/workers/              Compiler worker module (wired to UI in RF-199)
e2e/                      Playwright Chromium end-to-end tests
fixtures/                 Synthetic raw text, TeX, and expected extraction fixtures
tests/                    Dependency-free node:test repository and contract checks
tools/                    Plan checker, release-archive check, and native fixture smoke test
docs/                     Specification, roadmap, audit fix plan, ADRs, evidence, and templates
.agents/skills/           Discoverable task workflow
.github/workflows/        CI checks and main-only Pages deployment
```

## License and distribution

ResumeForge is licensed under **`AGPL-3.0-or-later`** (approved by the repository owner in `RF-197` per [ADR-0004](docs/adr/0004-compiler-licensing.md)). See [LICENSE](LICENSE), [NOTICE](NOTICE), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and [third-party review](docs/THIRD_PARTY.md) for the full license text, attributions, and AGPL-3.0 §13 Corresponding Source offer. User-authored resumes compiled to PDF remain the user's own work.
