# Contributing to ResumeForge

Read [AGENTS.md](AGENTS.md) and the [task skill](SKILL.md) before starting. The same process applies to humans and coding agents.

- [Development workflow](docs/DEVELOPMENT_WORKFLOW.md): task selection, status, acceptance, stop conditions.
- [Git workflow](docs/GIT_WORKFLOW.md): branch names, Conventional Commits, review, CI, local-only fallback and rollback.
- [Engineering standards](docs/ENGINEERING_STANDARDS.md): TypeScript, React, deterministic logic, privacy, tests and dependencies.
- [Task documentation](docs/TASK_DOCUMENTATION.md): mandatory engineering learning record and ADR rules.
- [Roadmap](docs/IMPLEMENTATION_ROADMAP.md) and [task JSON](docs/TASKS.json): scope, dependencies and acceptance.

One task branch, one coherent change, one record, one integration gate. Never mark an incomplete task accepted or merge unverified work. Pick the first eligible `TODO` task in [`docs/TASKS.json`](docs/TASKS.json) whose dependencies are `DONE` on `main`; the current backlog is Phase 23 (`RF-261` onward, see [the improvement plan](docs/IMPROVEMENT_PLAN.md)). The repository is hosted at <https://github.com/ru5iru/ResumeForge>, CI runs on every push and pull request, and the project is licensed `AGPL-3.0-or-later` (see [LICENSE](LICENSE)). Do not commit actual resume data, secrets, personal paths or private logs. Releases, tags, new licences and repository settings need owner approval.
