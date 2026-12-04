# Release and deployment

## Before MVP release

- Compiler gate signed off; all required RF tasks DONE with evidence; optional native tasks excluded.
- License/third-party notices approved, reproducible lockfile and compiler manifest present, security audit complete.
- CI passes on exact release commit. Supported browser matrix, offline run, backup restore, independent PDF extraction, accessibility and performance evidence recorded.
- Documentation clearly states limitations: heuristic parser, technical ATS checks, supported scripts/packages, browser storage eviction and plaintext backups.

## Static deployment (planned)

`npm ci && npm run check && npm run build`; deploy `dist/` to HTTPS static origin. Verify correct WASM MIME, worker scripts, base path and same-origin assets, CSP and cache headers. Use versioned immutable assets; service worker and HTML revalidated. Do not deploy user documents or secrets. Preview production build locally; verify install/offline after full cache. Keep previous coherent release artifacts for rollback; do not roll back to app incompatible with migrated DB. If migration irreversible, require export backup before update and recovery plan. No real remote is configured by starter. Tag release only after evidence and owner approval.

## Deferred native

Tauri is optional. Evaluate OS support, WebView compatibility, capability permissions, signing, update process, offline compiler choice and storage origin migration. Use explicit backup transfer; do not assume browser IndexedDB is shared with native app.
