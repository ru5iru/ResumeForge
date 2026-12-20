# ResumeForge Browser Support Matrix

Last verified: 2026-12-20 (`RF-149`, `RF-298`).

## Supported Matrix

| Browser / Platform | Mode | Verification Status | Notes |
|---|---|---|---|
| **Chrome / Edge (Chromium)** on Windows 11 / Linux | Installed PWA & browser mode | **PASS** (full Playwright Chromium E2E suite) | Full support: IndexedDB, Service Worker offline shell & compiler precache, installable `manifest.webmanifest`, PDF.js, CodeMirror 6, CSP, WCAG AA contrast, performance budgets. |
| **Firefox** on Windows / Linux | Browser mode | **CI smoke subset (`firefox-smoke` in GitHub Actions, `RF-298`)** | Full support for structured editing, IndexedDB, CodeMirror 6, PDF.js, ATS validation, `.tex`/`.pdf`/JSON backup export. Desktop PWA installation (`beforeinstallprompt`) is not supported natively in desktop Firefox. |
| **WebKit (Playwright Linux)** | Browser smoke engine check | **CI smoke subset (`webkit-smoke` in GitHub Actions, `RF-298`)** | **Playwright WebKit is not Safari.** Passing `webkit-smoke` verifies WebKit rendering, IndexedDB, and BusyTeX WASM compilation on Linux, but does not cover macOS/iOS Safari ITP 7-day storage eviction, Apple Home Screen PWA behavior, or VoiceOver (covered manually in `RF-300`). |
| **macOS / iOS Safari** | Optional / best-effort | **Manual pass required (`RF-300`) — macOS/iOS CI runner not provisioned** | Chrome/Edge on macOS share the verified Chromium engine; Safari/iOS differs in `StorageManager.persist()`, 7-day idle eviction (`RF-296`), and PWA install UX. |

## Explicitly Documented Unsupported / Environment-Dependent Features

1. **Insecure HTTP contexts (`http://` outside `localhost`/`127.0.0.1`):** Service Worker registration and offline shell caching are blocked by browser security policy (`SECURE_CONTEXT_REQUIREMENT_NOTE`). Local editing and IndexedDB still function.
2. **Desktop Firefox PWA installation:** Desktop Firefox does not expose Chromium's `beforeinstallprompt` standalone desktop install flow; ResumeForge runs in standard browser mode with full local persistence and export.
3. **StorageManager APIs in restricted/private browsing:** When `navigator.storage.estimate()` or `navigator.storage.persist()` are unavailable, `StorageSettingsPanel` displays explicit unavailable-API messaging and disables the persist trigger cleanly.
4. **Non-standard `performance.memory`:** Only exposed in Chromium; skipped safely on Firefox/Safari.
5. **Binary PDF font-embedding table inspection:** Browser PDF.js verifies Unicode extraction quality (`U+FFFD` / PUA glyphs) but cannot inspect binary font-embedding tables; marked `not_assessed` rather than `pass`.
