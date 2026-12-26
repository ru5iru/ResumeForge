# ResumeForge

Local-first, deterministic ATS-friendly LaTeX resume builder running in your web browser. No backend, AI, user accounts, telemetry, or cloud storage.

**Status:** Stable (`v1.0.0` released; later changes are listed under Unreleased in the changelog). The built application stores resumes in IndexedDB, imports pasted text and `.txt` files with a review step, edits them in structured forms or as custom LaTeX, compiles PDFs in the browser with BusyTeX (pdfLaTeX) using twelve templates, exports `.pdf` and `.tex`, runs technical ATS readability checks, keeps version history, backs up one resume or the whole workspace as JSON, and works offline after the app and compiler have been saved on the device.

Compiling needs the PDF compiler, about 125 MB. It is only downloaded when you ask for it or compile your first PDF.

## Quick start

Use Node.js 22.12+ (22.x recommended), npm 10+, and Git. From this directory:

```sh
npm ci
npm run stage:compiler   # fetch the BusyTeX assets needed to compile PDFs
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

## Known limits

- PDF compile supports Latin, Latin-1, Latin Extended-A and common resume symbols. Other scripts (for example Sinhala, Tamil, CJK or Arabic) are reported, and are kept in the `.tex` export for XeLaTeX or LuaLaTeX.
- Only pasted text and `.txt` files can be imported. PDF and Word files cannot.
- Automated tests run in Chromium only. Firefox, Safari, real phones and screen readers have not been verified for the current build.
- IndexedDB data and backup files are not encrypted.

Open work from the latest re-audit is planned as `RF-245`–`RF-260` in [docs/AUDIT_FIX_PLAN.md](docs/AUDIT_FIX_PLAN.md).

## Agent-driven implementation — start here

Read [AGENTS.md](AGENTS.md) and [SKILL.md](SKILL.md). The reusable skill is also installed in `.agents/skills/resumeforge-task/` for compatible coding agents. Check `docs/TASKS.json` for current task states and [docs/AUDIT_FIX_PLAN.md](docs/AUDIT_FIX_PLAN.md) for post-audit work. One task branch and one engineering record per task; see [development workflow](docs/DEVELOPMENT_WORKFLOW.md), [Git conventions](docs/GIT_WORKFLOW.md), [engineering standards](docs/ENGINEERING_STANDARDS.md), and [learning-record instructions](docs/TASK_DOCUMENTATION.md).

## Hosted development preview

The preview address is [ru5iru.github.io/ResumeForge](https://ru5iru.github.io/ResumeForge/). Pushes or reviewed merges into `main` run `npm ci` and `npm run check`, then publish the checked `dist/` artifact. Failed checks retain the last successful deployment. Task branches and pull requests run checks without publishing.

See the [Pages preview runbook](docs/RELEASE.md#github-pages-development-preview) for repository settings, verification, retries, and rollback.

## Product documentation

1. [Project specification](docs/PROJECT_SPECIFICATION.md) — scope, behaviors, and acceptance.
2. [Architecture](docs/ARCHITECTURE.md) — module boundaries, data flow, stack, and storage.
3. [End-user guide](docs/USER_GUIDE.md) — current capabilities and known issues.
4. [Post-audit fix plan](docs/AUDIT_FIX_PLAN.md) — file-level plan for post-audit tasks from `RF-187`.
5. [Implementation roadmap](docs/IMPLEMENTATION_ROADMAP.md) and [machine-readable tasks](docs/TASKS.json).
6. [Data model](docs/DATA_MODEL.md), [interface contracts](docs/INTERFACE_CONTRACTS.md), and [template guide](docs/TEMPLATE_GUIDE.md).
7. [ATS validation](docs/ATS_VALIDATION.md), [security/privacy](docs/SECURITY_PRIVACY.md), and [testing](docs/TEST_STRATEGY.md).
8. [Contributor guide](CONTRIBUTING.md), [coding-agent instructions](AGENTS.md), [release guide](docs/RELEASE.md), and [ADRs](docs/adr/0001-local-first.md).

## Repository map

```text
src/app/                  React router, layout shell, and route views
src/components/           UI primitives, dashboard, import, editor, preview, source, storage
src/modules/              Domain schemas, Dexie storage, parser, templates, compiler, validation, offline
src/workers/              Compiler worker that runs BusyTeX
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
