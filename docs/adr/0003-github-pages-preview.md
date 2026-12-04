# ADR-003 — Early GitHub Pages development preview

- Status: Accepted scope decision; local setup verified; integration pending
- Date: 2026-12-04
- Related task: RF-160
- Owner approval: After the proposal to add preview deployment before RF-002, the owner requested: "do the setup, and required actions for setting up the github pages for the repo".
- Supersedes: None

## Context and constraints

RF-001 is accepted on `main`. The owner needs a hosted view after each subsequent task reaches `main`. The static React/Vite shell has no backend or runtime credentials. Production deployment documentation is currently scheduled at RF-153, which also depends on later security, compiler and PWA work.

## Options considered

1. Wait for RF-153: preserves the original sequence but does not provide the requested early verification.
2. Publish build output through a separate `gh-pages` branch: introduces generated files and another branch to maintain.
3. Use GitHub Actions to publish the checked `dist/` artifact from `main`: reuses existing CI and the public repository's Pages support without adding application dependencies.

## Decision and rationale

Use option 3 for a development preview at `https://ru5iru.github.io/ResumeForge/`. Append RF-160 to the machine-readable backlog, dependent only on accepted RF-001, and explicitly execute it before RF-002. Preserve RF-001 through RF-159 and their dependencies; RF-153 remains the complete production deployment and rollback gate.

Keep the existing relative Vite base (`./`) and planned hash routing, verifying built asset URLs at the project subpath. Deploy only `dist/` from successful checks on `main`; PRs and task branches receive checks with read-only repository permissions. Pages write and OIDC permissions belong only to the deployment job. Pin added Pages actions to official commit revisions. Keep owner review and PR integration; this scope approval does not waive them or authorize automatic merging.

## Consequences and mitigations

The public preview initially contains only the starter screen and synthetic fixture. No compiler assets, application license selection, PWA implementation or release tag is included. Future compiler MIME/worker requirements, CSP, cache control, privacy and offline acceptance must still be demonstrated before production sign-off. Revisit hosting if those requirements cannot be met on Pages.

Pages is configured to use Actions rather than a source branch. The `github-pages` environment permits deployments from `main` only. Failed checks retain the previous published version. Serialize publication and retain a manual workflow trigger on `main` for recovery. Use a reviewed revert and successful main build for preview rollback; later database changes require RF-153's fuller compatibility procedure.

## Verification and revisit criteria

RF-160 records clean dependency installation, configured checks, workflow review, local production subpath requests, actual Pages settings and any browser/hosted verification gaps. Task-branch/PR CI results belong to the exact review head. First publication and hosted browser smoke checks occur only after owner review and integration on `main`; record them as pending until observed. Revisit for custom domains, origin/storage changes, routing changes, compiler adoption or production security policies.
