# ADR-0005: Optional Native Desktop Packaging via Tauri v2 (Post-MVP)

- **Status:** Proposed (Post-MVP Optional — pending owner release sign-off before any native binary distribution)
- **Date:** 2026-12-10
- **Task:** `RF-156`
- **Related ADRs:** `docs/adr/0001-local-first.md`, `docs/adr/0002-compiler-selection.md`, `docs/adr/0004-compiler-licensing.md`

---

## 1. Context

ResumeForge ships primarily as a browser-first, desktop-installable PWA (Chrome/Edge desktop install + Firefox browser mode). Some users prefer a standalone OS installer (`.exe` / `.msi` on Windows) without relying on browser-managed PWA installation. Phase 10 evaluates optional native desktop packaging using **Tauri v2** while preserving ResumeForge's strict zero-backend, offline-first, sandboxed-compiler security posture.

---

## 2. Decision: Compiler Strategy

**Decision:** **Reuse the existing in-browser WebAssembly BusyTeX compiler** inside Tauri's WebView rather than bundling or invoking a host-OS native `pdflatex` / TeX Live binary.

### Rationale
1. **Identical sandbox boundary:** Untrusted LaTeX input continues to execute exclusively inside a dedicated Web Worker + WebAssembly sandbox with zero OS process spawning, zero shell-escape risk, and zero host filesystem access.
2. **Single codebase & deterministic output:** The native shell serves the exact same `dist/` static bundle built by `npm run build`, guaranteeing identical template rendering, PDF output, ATS validation, and backup JSON format between browser PWA and native builds.
3. **Installer size & maintenance:** Avoiding a bundled native TeX Live distribution keeps installer size small and avoids per-OS native TeX binary security patching.

### Rejected Alternative
- **Invoking host-installed `pdflatex` or bundling native TeX binaries via Tauri `shell` plugin:** Rejected because spawning host processes on untrusted `.tex` input widens the attack surface (`--shell-escape`, arbitrary file reads, PATH hijacking), requires broad `shell` / `fs` capabilities, and fragments behavior across operating systems.

---

## 3. OS Support Matrix & Licensing

| Platform | WebView Runtime | Support Tier | Installer Format |
| --- | --- | --- | --- |
| Windows 10/11 (x64) | Microsoft Edge WebView2 (preinstalled on Win 11) | Primary prototype (`RF-157`) | NSIS (`.exe`) / WiX (`.msi`) |
| macOS 13+ (Apple Silicon / Intel) | WKWebView | Deferred post-prototype | `.dmg` / `.app` (requires Apple Developer ID notarization) |
| Linux (Ubuntu/Debian/Fedora) | WebKitGTK | Deferred post-prototype | `.AppImage` / `.deb` |

### License Compatibility
- **Tauri v2 (`tauri`, `tauri-build`):** Dual-licensed under **MIT / Apache-2.0** — compatible with ResumeForge's repository and third-party notice obligations.
- **Compiler runtime:** Reuses the already-audited WebAssembly BusyTeX assets approved in `docs/adr/0004-compiler-licensing.md` (no new copyleft native binaries introduced).
- **WebView2 Bootstrapper (Windows):** Microsoft Edge WebView2 Evergreen runtime is provided by Windows; do not redistribute unapproved proprietary binaries without owner approval.

---

## 4. Threat Model (STRIDE & Minimum Capabilities)

| Threat | Mitigation in Tauri Shell |
| --- | --- |
| **Arbitrary filesystem access** (compromised WebView or malicious `.tex`) | Grant **zero** `fs:*` capabilities in `capabilities/default.json`; all resume persistence stays inside WebView IndexedDB and standard browser download/file-picker dialogs. |
| **Command execution / shell escape** | Grant **zero** `shell:*` or `process:*` capabilities; compiler executes strictly inside WASM Web Worker. |
| **Data exfiltration / outbound network** | Enforce strict Tauri CSP matching `public/_headers` (`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'`). |
| **IPC surface expansion** | Expose **zero** custom Rust `#[tauri::command]` handlers in the MVP prototype; capability file includes only `core:default`. |
| **Origin confusion / silent data loss** | Document clearly that native WebView origin (`http://tauri.localhost` / `tauri://localhost`) is isolated from browser origins (`https://...`); users migrate data explicitly via ResumeForge JSON backup export/import (`RF-158`). |
| **Tampered installer or unsigned binary** | Require code signing and explicit opt-in updates accepted by the release owner before any public native release (`RF-159`). |
