---
name: resumeforge-task
description: Implement exactly one ResumeForge roadmap task with dependency checks, focused engineering, tests, a learning record, Conventional Commits, and a review-ready handoff. Use for starting, resuming, reviewing, or closing an RF task.
---

# Execute one ResumeForge task

All paths are relative to the repository root, regardless of where this skill was discovered. Read root `AGENTS.md` first. This is the portable workflow; its discoverable copy is `.agents/skills/resumeforge-task/SKILL.md`.

## 1. Select and prepare

Inspect Git status, current branch, accepted main baseline, `docs/TASKS.json`, matching `docs/IMPLEMENTATION_ROADMAP.md` row, predecessor record, and relevant product/technical docs. If no task was specified, select the first eligible TODO task. For a resume, use the existing active branch and record; do not create another task. Confirm prerequisites accepted, scope, ownership decisions and clean working tree. Report blocking conflicts rather than modifying unrelated work.

Read `docs/DEVELOPMENT_WORKFLOW.md`, `docs/GIT_WORKFLOW.md` and `docs/ENGINEERING_STANDARDS.md`. Create `task/rf-nnn-short-slug` from accepted main. Copy `docs/templates/TASK_RECORD.md` into `docs/evidence/RF-NNN.md`, replace placeholders, mark IN_PROGRESS in JSON and record the intended approach and checks. Do not use the illustrative example as evidence.

## 2. Implement and verify

Make the smallest coherent change; use existing interfaces and project conventions. Protect local-first and no-AI constraints. Write or update meaningful tests, including failure paths; use synthetic fixtures. If needed, consult the security, testing, domain, compiler or template guidance. Avoid speculative abstractions. Explain concrete design choices and alternatives. For significant decisions use `docs/templates/ADR.md` and seek owner approval before acting if required.

Run task acceptance commands first, then configured repo gates (`npm run check:plan`, `npm test`, `npm run check` when dependencies are present; additional format/lint/browser checks as introduced). Inspect diff and staged files; never report unrun checks as passing. If something fails, investigate within scope, add regression tests when appropriate, record the failure and fix; stop when blocked. No weakening gates or silent skips.

## 3. Write the learning record

Follow `docs/TASK_DOCUMENTATION.md`. Finish all headings in `docs/evidence/RF-NNN.md`: summary, scope, implementation, best practices and why, decisions/alternatives, design patterns, error and vulnerability analysis, tests and acceptance evidence, learning, risks and follow-ups, handoff. Use actual code references, observed outcomes and explicit uncertainty. State `None — reason` only when genuinely not applicable. No personal data, secrets or raw private logs.

Set `Local acceptance: PASS` only if all required local criteria passed. Set `Integration gate: PENDING` for a review candidate. If blocked, record `Local acceptance: BLOCKED` or `FAIL`, leave JSON BLOCKED or IN_PROGRESS, and identify the next action. Mark DONE only for a locally accepted candidate with completed evidence; accepted main is the prerequisite boundary. Run the structural record checker through `npm run check:plan` after writing the record.

## 4. Commit and hand off

Follow `docs/GIT_WORKFLOW.md`: explicit staging, staged diff review, conventional subject and `Task: RF-NNN` trailer. Commit code, tests, task state and record together if authorized. Do not include unrelated files or credentials. If authorized to push/open a PR, use the PR template. CI and independent owner review must refer to the exact candidate head; any subsequent code change requires re-verification. Offline/local-only integration requires explicit owner acceptance of the documented local gate; do not call it hosted CI.

Return task ID/title, status (local candidate versus integrated), branch/commit, files and learning-record link, test summary, key rationale, unresolved risks and next eligible task. Stop before the next task. If review is pending, no dependent task is eligible yet.
