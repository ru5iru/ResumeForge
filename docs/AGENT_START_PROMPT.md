# Start or resume an agent session

Copy the following into your coding agent after opening the repository root. Use a new task invocation after each accepted integration.

```text
Read AGENTS.md and SKILL.md, then follow the resumeforge-task skill.
Inspect Git status and docs/TASKS.json. Implement only the first eligible TODO task (RF-001 on the initial baseline), or resume the existing active task if present. Confirm accepted prerequisites on main.
Follow the development, Git, engineering and task documentation standards. Create a dedicated task branch; implement the smallest complete change, test and review it. Complete docs/evidence/RF-NNN.md with concrete technical explanations, best practices and why, alternatives, patterns, errors/vulnerabilities and mitigations, verification, lessons and risks.
Do not claim unrun tests or CI passed. Keep task status honest. Prepare a Conventional Commit with Task: RF-NNN trailer; I authorize local task-branch commits only. Do not push, open a PR, merge or publish without my approval. Stop after one task and report the record, test results, commit, integration status and next task.
```

For a specific task replace the selection sentence with `Implement only RF-NNN if its prerequisites are accepted; otherwise report why it is blocked.` For a review session request `Review the existing candidate for RF-NNN against its acceptance, record, diff and checks; do not change task scope or merge.`

Codex-style discovery uses `.agents/skills/resumeforge-task/SKILL.md`. For agents that do not automatically read AGENTS.md or discover that path, explicitly reference root `AGENTS.md` and `SKILL.md`. No agent-specific account or plugin is needed for these Markdown files. The root skill is the source; keep the discoverable copy identical. References: https://agentskills.io/specification and https://developers.openai.com/api/reference/cli.
