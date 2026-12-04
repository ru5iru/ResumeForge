# Development workflow

## State model

`TODO` → `IN_PROGRESS` → `DONE` (local acceptance candidate) → accepted on main via integration gate. `IN_PROGRESS` may become `BLOCKED` and return to `IN_PROGRESS` after resolution. `DONE` in an unmerged branch is not acceptance. The current accepted `main` task state governs eligibility, not a branch's aspirational status. Never begin a dependent task until the predecessor's accepted record and commit are on main. The only active task is the current one; blocked tasks halt sequential progress. An owner-approved plan update may change dependencies while preserving IDs and history.

## Per-task lifecycle

| Stage | Required action | Exit criterion |
|---|---|---|
| Select | Read task, prerequisites, relevant docs and accepted evidence | Scope and dependencies verified |
| Prepare | Check status, branch from main, create task record, mark IN_PROGRESS | No conflicting work; plan and risks recorded |
| Implement | Make focused change and tests; use approved dependencies | Deliverable matches task; no unrelated changes |
| Verify | Run task tests, configured quality gates, negative tests and diff review | Actual output supports each criterion |
| Document | Complete record, decisions, patterns, risk analysis and lessons | Reader can reproduce and understand work |
| Candidate | Update JSON DONE, run plan/checks again, stage and commit | Evidence committed with change; exact head known |
| Integrate | Authorized PR/owner review + verified CI, or approved local-only gate | Accepted main contains task and evidence |
| Handoff | Report outcome and stop | Next task waits for user or explicit continuation |

### Handling problems

- Missing prerequisite or scope conflict: stop before edits. Ask owner only for decisions that cannot be inferred safely.
- Test failure: investigate, correct within task, rerun, document. If blocked, retain honest status and partial evidence; do not delete tests to pass.
- Unexpected related issue: fix only if needed to meet current acceptance; otherwise propose follow-up with reproduction and impact. No hidden expansion.
- Flaky tests: collect repeat evidence, identify cause; quarantine only with explicit approval, documented risk and follow-up. A skipped mandatory test is not PASS.
- Compiler candidate failure: preserve comparison evidence; seek explicit plan change if a candidate cannot satisfy its task. Do not pretend a fallback proves browser feasibility.
- New dependency: justify need, license, pin/lock, offline and security effects; obtain approval for material unplanned changes.

## Definition of ready

Task ID and acceptance known; dependencies accepted on main; one active task; relevant environment, fixture and test commands available or gaps identified; scope/approval resolved; branch ready.

## Definition of done

Deliverable and tests meet every task criterion; local required checks pass; record is substantive and specific; no unresolved release-blocking issues; state, docs, ADRs and code agree; review-ready commit created; authorized integration review and CI/local gate passed before treating task as accepted. A purely structural checker does not prove substantive quality. No task is complete on the basis of code generation alone.

## Review cadence

Owner reviews one task at a time. A coding agent self-review is useful but is not independent owner review. Do not auto-approve or claim to be the reviewer. Keep the next task recommendation short and stop. Prefer targeted verification and reuse existing tests to avoid repeated irrelevant research, but never trade required checks for speed.
