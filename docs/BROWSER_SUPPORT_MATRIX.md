# ResumeForge Browser Support Matrix

Last verified: 2026-12-10 (`RF-149`, Windows 11 Pro x64).

## Supported Matrix

| Browser / Platform | Mode | Verification Status | Notes |
|---|---|---|---|
| **Chrome / Edge (Chromium)** on Windows 11 | Installed PWA & browser mode | **PASS** (11/11 Playwright Chromium E2E specs) | Full support: IndexedDB, Service Worker offline shell & compiler precache, installable `manifest.webmanifest`, PDF.js, CodeMirror 6, CSP, WCAG AA contrast, performance budgets. |
| **Firefox** on Windows / Linux | Browser mode | **Supported (browser mode); Playwright Firefox binary not provisioned in current CI** | Full support for structured editing, IndexedDB, CodeMirror 6, PDF.js, ATS validation, `.tex`/`.pdf`/JSON backup export. Desktop PWA installation (`beforeinstallprompt`) is not supported natively in desktop Firefox. |
| **macOS** (Chrome / Edge / Safari) | Optional / best-effort | **Optional — macOS CI runner not provisioned** | Chrome/Edge on macOS share the verified Chromium engine; Safari/WebKit differs in `StorageManager.persist()` behavior and PWA install UX. |

## Explicitly Documented Unsupported / Environment-Dependent Features

1. **Insecure HTTP contexts (`http://` outside `localhost`/`127.0.0.1`):** Service Worker registration and offline shell caching are blocked by browser security policy (`SECURE_CONTEXT_REQUIREMENT_NOTE`). Local editing and IndexedDB still function.
2. **Desktop Firefox PWA installation:** Desktop Firefox does not expose Chromium's `beforeinstallprompt` standalone desktop install flow; ResumeForge runs in standard browser mode with full local persistence and export.
3. **StorageManager APIs in restricted/private browsing:** When `navigator.storage.estimate()` or `navigator.storage.persist()` are unavailable, `StorageSettingsPanel` displays explicit unavailable-API messaging and disables the persist trigger cleanly.
4. **Non-standard `performance.memory`:** Only exposed in Chromium; skipped safely on Firefox/Safari.
5. **Binary PDF font-embedding table inspection:** Browser PDF.js verifies Unicode extraction quality (`U+FFFD` / PUA glyphs) but cannot inspect binary font-embedding tables; marked `not_assessed` rather than `pass`.
