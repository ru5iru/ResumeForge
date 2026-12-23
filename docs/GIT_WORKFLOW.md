# Git workflow

## Branch strategy

Use a lightweight trunk-based approach: protected `main` plus one short-lived task branch, e.g. `task/rf-001-lock-dependencies`. No permanent `develop` branch. `main` is the accepted, recoverable baseline. Start each task only from the accepted main commit; update from remote only if authorized. Do not overwrite user work or use `git reset --hard`, `git clean -fd`, forced checkout, force push, or history rewriting. Never fabricate Git identity. Configure your own name/email if Git requires them.

```sh
git status --short --branch
git branch --show-current
git log -5 --oneline
# After verifying main is clean and accepted:
git switch main
git switch -c task/rf-001-lock-dependencies
```

If resuming, switch to the existing task branch only after checking for conflicting changes. Do not create parallel task branches for dependent work.

## Conventional Commits

Use Conventional Commits 1.0.0 (https://www.conventionalcommits.org/en/v1.0.0/). Project convention: lowercase type and optional scope, imperative subject (aim <=72 characters, no trailing period), optional body explaining why, mandatory task trailer on RF work. Blank line between subject, body and trailers.

```text
chore(deps): lock starter dependencies

Ensure clean installs resolve the same dependency graph locally and in CI.

Task: RF-001
```

Types: `feat` functionality, `fix` bug correction, `docs` documentation, `test` tests, `refactor` behavior-preserving restructure, `perf` performance, `build` tooling/dependencies, `ci` pipeline, `style` formatting only, `chore` maintenance. Use `revert` for rollback. Use `!` and/or `BREAKING CHANGE:` for an approved breaking change; explain migration. Scope examples: `deps`, `parser`, `resume`, `storage`, `latex`, `compiler`, `ats`, `ui`, `docs`. Baseline preparation commits may use `chore(repo)` or `docs(repo)` without RF trailer because no roadmap task is started.

## Commit checklist

1. Inspect `git diff`, `git diff --check`, `git status --short`; run actual acceptance checks. Ensure synthetic fixtures and no secrets or build artifacts. Keep generated lockfiles when appropriate.
2. Stage only explicit task files (`git add <paths>`), including tests, task state and record; avoid blind `git add .`. Inspect `git diff --cached --stat`, `git diff --cached`, `git diff --cached --check`.
3. Prefer one atomic reviewable commit per task; meaningful intermediate commits are allowed on a task branch if needed, but no unrelated changes. Do not amend published history. Use a conventional commit with RF trailer. Use `git show --stat HEAD` and `git status --short` to verify. Do not commit if user has not authorized committing.
4. Candidate DONE is included in the commit with local acceptance PASS; integration gate remains PENDING in the record until review. Do not write a commit's own hash into its tracked contents (self-reference). The PR/head SHA or external handoff is the link to exact verification.

Example (RF-001 after implementation, not a command to run now):

```sh
git add package-lock.json .github/workflows/ci.yml docs/TASKS.json docs/evidence/RF-001.md
git diff --cached --check
git commit -m "chore(deps): lock starter dependencies" -m "Task: RF-001"
```

## Review, CI and integration

CI runs on pull requests and on pushes to `main` (RF-309). A task branch pushed without a pull request gets no CI run, so open the PR to get the checks, and the checks then run once per change instead of once for the push and again for the PR.

If authorized, push only task branch and open a PR with `.github/pull_request_template.md`; never push directly to main. Require owner review, green configured checks on exact final candidate SHA, no conflicts and all required acceptance evidence. Changes after approval invalidate stale checks/review; rerun. Prefer squash merge with conventional title and RF trailer or fast-forward for a single commit, as owner chooses. Verify accepted main and integration checks; delete branch only after confirmed merge and authorization. Do not auto-merge. No remote/protections are provisioned by this starter. Once a remote exists, owner should require PR review, status checks, no force pushes/deletions and branch up-to-date rules where supported. RF-016 implements later CI hardening.

For **local-only** repository: do not invent a remote CI run. Run configured local gates on clean candidate checkout, owner reviews exact commit and explicitly accepts local integration instead of hosted CI; capture decision in handoff/owner review note. With permission, fast-forward main only if unchanged (`git switch main`, `git merge --ff-only task/rf-NNN-slug` using real branch). If fast-forward fails, stop and review divergence; do not force. Verify main after integration. No task is accepted on main merely because the agent created a commit. If hosted CI is mandated by owner, remain pending until hosted checks run.

A tracked task record may show integration PENDING because it is committed before review. Treat the accepted main history + PR/CI record (or explicit local owner acceptance) as integration proof; never falsely edit a reviewed commit to claim it already passed CI. If desired, add a separate owner-authorized integration note later without changing task code. For failed candidate checks, fix on branch, update record/status honestly, re-run and obtain fresh review.

## Branch protection (repository owner setting)

`main` is not protected at the time of the re-audit (RF-257, finding F18): the GitHub API reports
"Branch not protected". This is a repository setting that only the owner can change, so it is
recorded here and not changed by a pull request. To close the gap, in Settings, Branches, add a
rule for `main` that:

- requires a pull request before merging;
- requires the `check` status check to pass, and the branch to be up to date;
- blocks force pushes and branch deletion.

Until the rule exists, CI still runs on every push and pull request, but nothing stops a merge
while it is red.

## Rollback

Prefer `git revert` of accepted changes with a separate approved corrective task or incident record. Check dependent tasks and status consistency, migration reversibility, data backup and tests; never reset shared main. Record why reverted and what must be revalidated. Release tags/publishing require owner approval.
