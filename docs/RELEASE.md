# Release and deployment

## Before MVP release

- Compiler gate signed off; all required RF tasks DONE with evidence; optional native tasks excluded.
- License/third-party notices approved, reproducible lockfile and compiler manifest present, security audit complete.
- CI passes on exact release commit. Supported browser matrix, offline run, backup restore, independent PDF extraction, accessibility and performance evidence recorded.
- Documentation clearly states limitations: heuristic parser, technical ATS checks, supported scripts/packages, browser storage eviction and plaintext backups.

## GitHub Pages development preview

RF-160 adds an early pre-MVP preview under [ADR-003](adr/0003-github-pages-preview.md), independent of final release sign-off. Expected URL: <https://ru5iru.github.io/ResumeForge/>. Availability begins with the first successful deployment after review and merge.

### Repository configuration

1. In `ru5iru/ResumeForge`, open **Settings → Pages → Build and deployment** and choose **GitHub Actions** as Source. Do not choose the repository root or `docs/` as a source branch: those contain source and project documentation, not the Vite build.
2. Use the `github-pages` environment with a selected deployment branch policy allowing `main` only. Keep existing PR review and repository protection settings.
3. Merge the reviewed setup PR into `main`. `.github/workflows/ci.yml` keeps the `check` job (`npm ci --no-audit --no-fund`, then `npm run check`), uploads only its `dist/` output, and runs `deploy` only after successful checks on a main push or manual main dispatch. PR and task-branch checks do not upload or deploy Pages artifacts. Only `deploy` has `pages: write` and `id-token: write`.

No personal access token, application secret, generated-files branch or extra npm dependency is required by the workflow. Added Pages actions are pinned to official commit revisions. Workflow concurrency is grouped by workflow/ref with in-progress runs retained, serializing main checks and publication.

### Verify a deployment

Open **Actions → Starter CI** for the intended main commit. Confirm `check` and `deploy` succeed, then use the deployment URL in the `github-pages` environment. Verify the ResumeForge heading, implementation status and synthetic fixture; reload the `/ResumeForge/` URL directly and confirm the JS and CSS load from that project path without failed asset requests.

Vite retains `base: './'`; built entry URLs are relative to the project root. Planned hash routes remain compatible with Pages. Do not add history routes without a separate routing decision. A local production smoke check is:

```sh
npm ci --no-audit --no-fund
npm run check
npm run preview -- --base=/ResumeForge/ --port=4173 --strictPort
```

Open `http://127.0.0.1:4173/ResumeForge/`. In Windows PowerShell, use `npm.cmd` in the preview command so the npm wrapper forwards the Vite flags correctly. Local preview proves build/subpath behavior; it does not prove a hosted deployment ran.

### Retry, diagnose and roll back

- Failed checks: fix on a task branch, review and merge; the previous published version stays available.
- Failed deploy: verify Pages Source is GitHub Actions, the environment permits `main`, and the deploy job has the stated permissions. Re-run the failed main workflow, or use **Run workflow** with branch `main` to rebuild and publish a current checked artifact. A dispatch on another branch runs checks but cannot deploy.
- Blank page or missing assets: check the exact case-sensitive `/ResumeForge/` path and inspect JS/CSS requests. Publish `dist/`, not repository source. Allow Pages publication to finish before assessing the new version.
- Preview rollback: prepare a reviewed revert of the faulty main change and let the same checks/deployment publish it. Do not reset shared history. Once persistent data exists, assess schema compatibility and require backups before rolling back; RF-153 must demonstrate the complete production rollback procedure.

The initial preview does not include compiler binaries, installation/offline behavior, hardened CSP/cache policies or an MVP release. Reassess Pages against the selected compiler's MIME/worker/security needs before production sign-off. See [RF-160 evidence](evidence/RF-160.md) for actual settings/checks and any pending integration evidence.

## Production static deployment (planned)

`npm ci && npm run check`; deploy `dist/` to HTTPS static origin (`check` already includes the production build). Verify correct WASM MIME, worker scripts, base path and same-origin assets, CSP and cache headers. Use versioned immutable assets; service worker and HTML revalidated. Do not deploy user documents or secrets. Preview production build locally; verify install/offline after full cache. Keep previous coherent release artifacts for rollback; do not roll back to app incompatible with migrated DB. If migration irreversible, require export backup before update and recovery plan. The early Pages preview does not satisfy these production gates. Tag release only after evidence and owner approval.

## Deferred native

Tauri is optional. Evaluate OS support, WebView compatibility, capability permissions, signing, update process, offline compiler choice and storage origin migration. Use explicit backup transfer; do not assume browser IndexedDB is shared with native app.
