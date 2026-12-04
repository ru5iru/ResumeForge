# ResumeForge

Local-first, deterministic ATS-friendly LaTeX resume builder. Planned as a browser-only PWA, with optional native packaging after MVP. No backend, AI, user accounts, telemetry or cloud storage.

**Status:** pre-MVP starter repository, not a finished resume generator. The React shell displays a synthetic TeX fixture; compiler binaries, IndexedDB, editor, PWA and ATS checks are deliberately not implemented. The browser compiler is the first feasibility gate.

## Quick start

Use Node.js 22.12+ (22.x recommended), npm 10+, and Git. From this directory:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Do not open `index.html` directly with `file://`. `npm ci` needs registry access and installs the dependency graph locked in RF-001.

```sh
npm run check:plan   # no dependencies required
npm test             # no dependencies required: starter plan/fixture checks
npm run check        # after dependencies installed: plan + tests + production build
npm run preview      # after successful build
```

Optional native fixture smoke test (Linux/WSL with pdfLaTeX, Latin Modern and Poppler installed): `bash tools/native-fixture-smoke.sh`. This is not browser-compiler evidence.

## Agent-driven implementation — start here

Read [AGENTS.md](AGENTS.md) and [SKILL.md](SKILL.md). The reusable skill is also installed in `.agents/skills/resumeforge-task/` for compatible coding agents. Use the [ready-to-copy agent prompt](docs/AGENT_START_PROMPT.md). Check `docs/TASKS.json` for current task states and the roadmap for the owner-approved RF-160 preview setup before RF-002. One task branch and one engineering record per task; stop after each review-ready candidate. See [development workflow](docs/DEVELOPMENT_WORKFLOW.md), [Git conventions](docs/GIT_WORKFLOW.md), [engineering standards](docs/ENGINEERING_STANDARDS.md), and [learning-record instructions](docs/TASK_DOCUMENTATION.md). A DONE candidate is not accepted until reviewed and integrated on main.

## Hosted development preview

The preview address is [ru5iru.github.io/ResumeForge](https://ru5iru.github.io/ResumeForge/). It becomes available after the Pages setup is reviewed and merged, and the first deployment succeeds. Subsequent pushes or reviewed merges into `main` run `npm ci` and `npm run check`, then publish the checked `dist/` artifact. Failed checks retain the last successful deployment. Task branches and pull requests run checks without publishing.

See the [Pages preview runbook](docs/RELEASE.md#github-pages-development-preview) for repository settings, verification, retries and rollback. This is the pre-MVP starter, not evidence that browser compilation or offline installation is implemented.

## Product documentation

1. [Project specification](docs/PROJECT_SPECIFICATION.md) — scope, behaviors and acceptance.
2. [Architecture](docs/ARCHITECTURE.md) — module boundaries, data flow, stack and storage.
3. [Compiler proof of concept](docs/COMPILER_POC.md) — evaluate before full development.
4. [Implementation roadmap](docs/IMPLEMENTATION_ROADMAP.md) — 160 tasks, with the documented early preview exception.
5. [Machine-readable tasks](docs/TASKS.json) — IDs, prerequisites, deliverables, verification and status.
6. [Data model](docs/DATA_MODEL.md), [interface contracts](docs/INTERFACE_CONTRACTS.md) and [template guide](docs/TEMPLATE_GUIDE.md).
7. [ATS validation](docs/ATS_VALIDATION.md), [security/privacy](docs/SECURITY_PRIVACY.md) and [testing](docs/TEST_STRATEGY.md).
8. [Contributor guide](CONTRIBUTING.md), [coding-agent instructions](AGENTS.md), [release guide](docs/RELEASE.md), [decisions](docs/adr/0001-local-first.md).
9. [Initial verification](docs/evidence/STARTER_VERIFICATION.md) and [agent baseline verification](docs/evidence/AGENT_BASELINE.md).

## Repository map

```text
src/app/                  React starter shell
src/core/                 future canonical schema and pure helpers
src/modules/              feature boundaries; compiler contract included
src/workers/              reserved for isolated compilation/analysis
public/compiler/          intentionally no vendor binaries
fixtures/                 synthetic raw text, TeX, expected extraction
tests/                    starter dependency-free tests
tools/                    plan checker and native fixture smoke test
docs/                     specification, roadmap, ADRs, evidence and templates
.agents/skills/           discoverable task workflow
.github/workflows/        checks and main-only Pages deployment
```

## License and distribution

No application license has been selected by the owner. Do not assume this repository or future vendor code is cleared for redistribution. Compiler and package/font licensing is an explicit feasibility gate. See [third-party review](docs/THIRD_PARTY.md).
