# Engineering task records and learning journal

Every started RF task gets `docs/evidence/RF-NNN.md` from [TASK_RECORD.md](templates/TASK_RECORD.md). Complete it for implementation, documentation, spike, failure and blocked tasks. This is the durable learning journal; no duplicate write-up is required. A task is not complete without it. Do not write prospective documentation as if implementation already occurred.

## What to capture

- What and where: objective, acceptance criteria, changes, exact file/symbol references, before/after behavior and scope exclusions.
- Why: chosen approach, alternatives considered, trade-offs, constraints and measurable evidence. Explain why a practice fits this problem, not merely that it was used.
- Best practices: actual practices followed (e.g., reproducible installs, runtime validation, pure transformations), how applied, expected benefit and verification.
- Design patterns: name and map participants if actually used; otherwise explain why simple functions suffice. Include consequences and maintenance implications.
- Reliability/security: plausible failure/vulnerability, trigger, effect, mitigation, verification and remaining risk. Separate prevented-by-design from reproduced/fixed and hypothetical; avoid claiming exhaustive security coverage. Include privacy, accessibility, performance or supply-chain concerns when relevant.
- Testing: exact commands, environment, results (PASS/FAIL/NOT RUN), counts if observed, acceptance-by-acceptance mapping, failures and fixes. Preserve sanitized logs or links only as needed. No real resumes, secrets, machine-specific personal paths or fabricated outputs.
- Learning: at least one concrete transferable insight for future tasks; why the decision matters, common mistakes, reference to tests/docs, follow-up if needed.
- Handoff: local outcome, integration state, branch, related ADR, open risks and next task conditional on acceptance.

Use a compact record for tiny tasks and deeper explanation for complex decisions. `None — reason` is acceptable for genuinely inapplicable pattern/risk categories, not blanket filler. Keep exact headings from the template so the checker can verify structure. Replace all `{{...}}` placeholders before marking DONE. When blocked, document actual attempts, missing acceptance criteria and next unblock action. Never mark PASS for skipped mandatory checks.

## ADRs and durable knowledge

Use [ADR template](templates/ADR.md) for decisions affecting architecture, public contracts, security, licensing, data migrations, compiler selection or long-lived trade-offs. Number new ADRs uniquely, link task and record, include alternatives, consequences, owner approval and verification. Update the existing pending compiler ADR rather than duplicating it. Supersede accepted ADRs by referencing new ones instead of silently rewriting history. Small local implementation choices belong in the task record alone. Update the relevant architecture/domain docs if accepted contracts change. Update the roadmap/JSON together if scope changes are approved.

## Evidence vs integration

The candidate task record is committed with the change; its local acceptance is verifiable before commit. Hosted CI and review take place after the candidate commit, so record integration as PENDING and refer to external PR/CI evidence or owner-approved local integration in handoff. Do not fake a check or claim approval. Accepted main plus integration evidence is the gate for next task. See [Git workflow](GIT_WORKFLOW.md).

See [illustrative record](examples/EXAMPLE_TASK_RECORD.md) for level of detail; it is fictional and not a roadmap task. `npm run check:plan` checks required record structure for active/blocked/completed tasks and rejects unresolved placeholders for DONE; it cannot assess correctness or quality of explanations.
