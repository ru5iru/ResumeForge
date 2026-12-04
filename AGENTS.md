# ResumeForge — repository instructions for coding agents

## Mission and constraints

Build ResumeForge incrementally from the existing pre-development baseline. Product constraints: browser-first, desktop-installable PWA, no application backend or AI, local IndexedDB storage, deterministic parsing, structured and direct LaTeX editing, multiple ATS-friendly templates, real PDF and TEX export. No telemetry, cloud compiler, external runtime data transfer, invented resume facts or universal ATS ranking claims. Optional native packaging is post-MVP only.

## Read before acting

- `README.md`, `docs/PROJECT_SPECIFICATION.md`, `docs/ARCHITECTURE.md`, `docs/TASKS.json`, the matching roadmap row and relevant ADRs.
- `SKILL.md` (also discoverable at `.agents/skills/resumeforge-task/SKILL.md`), `docs/DEVELOPMENT_WORKFLOW.md`, `docs/GIT_WORKFLOW.md`, `docs/ENGINEERING_STANDARDS.md` and `docs/TASK_DOCUMENTATION.md`.
- Load the relevant domain contracts, `docs/SECURITY_PRIVACY.md`, `docs/TEST_STRATEGY.md`, and predecessor evidence as needed. Read the code and tests before changing them. Do not reread unrelated files needlessly.

## Non-negotiable execution rules

1. Default to one task per user invocation, in RF order, starting RF-001. Only start when all prerequisites are DONE on the accepted main baseline. No parallel task agents, speculative features or unrelated refactors. If the user asks to split a task, propose a documented dependency/acceptance update first; do not silently renumber existing tasks.
2. Inspect `git status --short --branch`, branch, history and task statuses. Preserve user changes. If conflicting or dirty unrelated work, stop safely and report. Do not stash/reset/clean it. Use a dedicated task branch from accepted `main`; never develop directly on main.
3. State task ID, objective, prerequisites, intended scope, tests and risks briefly. Copy `docs/templates/TASK_RECORD.md` to `docs/evidence/RF-NNN.md`, fill initial fields and mark task IN_PROGRESS. Keep plan and actual implementation aligned.
4. Implement the smallest maintainable change. Follow domain boundaries, types, error handling, security, privacy, accessibility and dependency practices. Add meaningful tests and regression coverage; test negative paths. Do not weaken checks, skip verification silently or invent results.
5. Review your diff and run the acceptance-specific commands and all currently configured relevant checks. Record exact commands, environment, results, limitations and any failures fixed. Never assert a full build, browser, CI or security check passed when it did not run.
6. Complete the **mandatory engineering task record** for every task, including docs-only work and investigations. Explain what changed, best practices applied and why, decisions and rejected alternatives, actual patterns or why none are needed, possible errors and vulnerabilities addressed or remaining, testing, lessons transferable to future tasks and follow-ups. Use concrete file/symbol references, not generic checklists. For cross-cutting decisions add/update an ADR, with owner approval when required.
7. Set DONE in the candidate branch only when local acceptance is satisfied and the record is complete. The task is not accepted until the integration gate in `docs/GIT_WORKFLOW.md` is satisfied. If checks cannot run or acceptance fails, use BLOCKED or IN_PROGRESS with evidence; never start dependent work. Pending review is not a reason to fabricate CI evidence.
8. Use Conventional Commits, explicit RF task trailer, narrowly scoped changes and the PR template. Stage explicit paths, check the staged diff, create a local commit only if authorized. Do not push, open PRs, merge, publish, rewrite history or change remote protections without authorization. Follow review and CI requirements; no automatic merge.
9. End with a concise task handoff (changes, rationale, record path, tests, risks, commit, gate status, next eligible task). Stop. Resume only on a new instruction or explicitly approved sequential run; never bypass per-task gates.

## Special gates

- RF-001 resolves lockfile/bootstrap. RF-003 and RF-011 require owner decisions on licensing and compiler selection. Do not redistribute unapproved binaries. Do not proceed beyond compiler gate without actual browser/offline/cancellation/text extraction evidence.
- Treat raw text, imported files and custom TeX as untrusted. Escape generated text; isolate and bound compilation; no shell escape or arbitrary network/package fetching; do not overwrite custom source or publish mismatched PDFs. Preserve ambiguous input for review. Use only synthetic fixtures and sanitized logs.
- Ask for owner approval for architecture changes, new licenses, scope changes, externally visible breaking changes, release actions, security exceptions or material dependencies outside the approved task. Record trade-offs and no-go decisions.

## Sources of truth

`docs/TASKS.json` = task state/dependencies; roadmap = task intent and acceptance; specification/accepted ADRs = product decisions; `docs/evidence/RF-NNN.md` = durable engineering learning and local verification; PR/review/CI = integration evidence. Resolve contradictions before implementation. Never treat examples as real evidence.
