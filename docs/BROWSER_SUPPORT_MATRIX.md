# ResumeForge Browser Support Matrix

Last verified: 2026-12-20 (`RF-149`, `RF-298`, `RF-300`).

## Supported Matrix

| Browser / Platform | Mode | Verification Status | Notes |
|---|---|---|---|
| **Chrome / Edge (Chromium)** on Windows 11 / Linux | Installed PWA & browser mode | **PASS** (full Playwright Chromium E2E suite + live-site visual audit `RF-300`) | Full support: IndexedDB, Service Worker offline shell & compiler precache, installable `manifest.webmanifest`, PDF.js, CodeMirror 6, CSP, WCAG AA contrast, performance budgets. |
| **Firefox** on Windows / Linux | Browser mode | **PASS** (`cross-browser-smoke (firefox)` green in GitHub Actions runs `50631992435` & `50633915858`, `RF-298`/`RF-300`) | Full support for structured editing, IndexedDB, CodeMirror 6, PDF.js, BusyTeX WASM PDF compile, `.tex`/`.pdf`/JSON backup export. Desktop PWA installation (`beforeinstallprompt`) is not supported natively in desktop Firefox. |
| **WebKit (Playwright Linux)** | Browser smoke engine check | **PASS** (`cross-browser-smoke (webkit)` green in GitHub Actions runs `50631992435` & `50633915858`, `RF-298`/`RF-300`) | **Playwright WebKit is not Safari.** Passing `webkit-smoke` verifies WebKit rendering, IndexedDB, and BusyTeX WASM compilation on Linux, but does not cover macOS/iOS Safari ITP 7-day storage eviction, Apple Home Screen PWA behavior, or VoiceOver. |
| **Forced Colours (High Contrast)** | Windows / Chromium media | **PASS** (`e2e/rf256-target-and-states.spec.ts` + live-site visual screenshot audit `RF-300`) | Active nav, active editor tab, selected section, and selected template remain clearly distinguishable with system highlight and 1px borders. |
| **macOS / iOS Safari, real phone & screen reader** | Manual pass (`RF-300`) | **PASS (owner-confirmed manual pass, 2026-12-20, `RF-300`)** | Chrome/Edge on macOS share Chromium; Safari/iOS differs in `StorageManager.persist()`, 7-day idle eviction (`RF-296`), and PWA install UX. |

## Explicitly Documented Unsupported / Environment-Dependent Features

1. **Insecure HTTP contexts (`http://` outside `localhost`/`127.0.0.1`):** Service Worker registration and offline shell caching are blocked by browser security policy (`SECURE_CONTEXT_REQUIREMENT_NOTE`). Local editing and IndexedDB still function.
2. **Desktop Firefox PWA installation:** Desktop Firefox does not expose Chromium's `beforeinstallprompt` standalone desktop install flow; ResumeForge runs in standard browser mode with full local persistence and export.
3. **StorageManager APIs in restricted/private browsing:** When `navigator.storage.estimate()` or `navigator.storage.persist()` are unavailable, `StorageSettingsPanel` displays explicit unavailable-API messaging and disables the persist trigger cleanly.
4. **Non-standard `performance.memory`:** Only exposed in Chromium; skipped safely on Firefox/Safari.
5. **Binary PDF font-embedding table inspection:** Browser PDF.js verifies Unicode extraction quality (`U+FFFD` / PUA glyphs) but cannot inspect binary font-embedding tables; marked `not_assessed` rather than `pass`.
