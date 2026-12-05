# ADR-0002 — Browser Compiler Selection (Gate 0 Sign-Off)

- Status: Accepted
- Date: 2026-12-05
- Related task: RF-011 (synthesizing RF-002–RF-010)
- Owner approval: Approved by repository owner on 2026-12-05 — selected TeXlyre BusyTeX (`TeX Live 2026.0` / `texlive-basic`), rejected SwiftLaTeX `v20022022` as NO-GO, and signed off Gate 0 to unlock Phase 1 (`RF-012`).
- Supersedes: None

## Context and constraints
ResumeForge requires a browser-only, local-first, offline-capable LaTeX-to-PDF compiler with no backend, no telemetry, no third-party runtime network calls, deterministic PDF text extraction for ATS validation, explicit runaway-job cancellation, and static HTTPS hosting compatibility (including GitHub Pages without COOP/COEP headers). Phase 0 (Gate 0) required proving these criteria on real desktop browsers before starting Phase 1 engineering foundation (`RF-012`).

## Options considered

1. **Option A — Select TeXlyre BusyTeX (`TeX Live 2026.0` / `texlive-basic` modular bundle) (Recommended):**
   - *Pinned revision:* `TeXlyre/texlyre-busytex-build` tag `build_wasm_46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86_31802832436_1` (commit `46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86`, Emscripten `5.0.4`, TeX Live `2026.0`, 7 modular files in `experiments/compiler/busytex/manifest.json`).
   - *Licensing:* `AGPL-3.0` / `AGPL-3.0-or-later` + `LPPL-1.3c` + `GFL-1.0` + `GPL-2.0-or-later` (`pdftex`), explicitly approved by the owner in `docs/adr/0004-compiler-licensing.md` (Option A, 2026-12-04) with Corresponding Source & attribution plan.
   - *Cross-browser PDF & extraction evidence (Windows 11 Pro Build 26300, i7-1065G7, 23.8 GiB RAM):*
     - **Chrome `158.0.8127.88`:** PASS (`init: 1,628 ms`, `cold: 3,606 ms`, 5-run warm `p50: 2,143 ms` / `max: 3,195 ms`, `86,938 B` `%PDF-`, 9/9 ordered anchors + `C#`, `R&D`, `100%`).
     - **Edge `158.0.4370.45`:** PASS (`init: 7,147 ms`, `cold: 4,734 ms`, `warm: 4,987 ms`, `86,938 B` `%PDF-`, 9/9 ordered anchors + `C#`, `R&D`, `100%`).
     - **Firefox `161.0`:** PASS (`init: 3,524 ms`, `cold: 2,510 ms`, `warm: 2,113 ms`, `86,938 B` `%PDF-`, 9/9 ordered anchors + `C#`, `R&D`, `100%`).
   - *Hosting compatibility:* Runs with `window.crossOriginIsolated === false` (no COOP/COEP headers or `SharedArrayBuffer` required) and strict same-origin CSP (`connect-src 'self'`, `worker-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`).
   - *Asset size:* `76.60 MiB` gzip (`80,318,424 B`, under `<= 100 MiB` target) / `121.78 MiB` raw (`127,695,112 B`); every individual file is `< 100 MB`.
   - *Unicode & packages (RF-008):* PASS on 2-page A4 (`102,330 B`) and US Letter (`102,291 B`) PDFs with 0 missing-glyph warnings across Latin-1 + Latin Extended-A (`José Álvarez`, `Zoë Müller`, `François-René Côté`, `Łukasz Dąbrowski`, `Søren Lindqvist`, `Åsa Nyström`), ligatures (`fi`/`fl`/`ffi`), and symbols (`C++`, `C#`, `.NET`, `R&D`, `100%`, `$250k`). All 5 direct + 22 transitive packages are inside `texlive-basic.data`. Unsupported non-Latin scripts emit explicit warnings via `script-scope.mjs`.
   - *Offline / privacy (RF-009):* PASS — 10 assets pre-cached in Service Worker Cache Storage; with local HTTP server shut down (`server.close()`) and CDP `offline: true`, clean reload compiled `fixtures/sample-resume.tex` in `3,191 ms` (`0` offline server requests, `0` third-party requests, `0` resume transfers); missing package failed locally in `315 ms`.
   - *Cancellation & recovery (RF-010):* PASS — invalid TeX failed cleanly in `505 ms`; `runaway.tex` terminated cleanly at `2,013 ms` via `worker.terminate()`; fresh worker reinitialized in `1,201 ms` and compiled valid PDF in `2,429 ms`; main-thread JS heap stayed bounded (`0.63 -> 1.49 MiB`).
   - *Security hardening:* Custom hardened worker (`experiments/compiler/busytex/spike/worker.js`) omits upstream `load_shell_handler_script` and hardcodes `shell_escape=false` (`--no-shell-escape`) and `remote_endpoint=null`.

2. **Option B — SwiftLaTeX `v20022022` (Rejected / NO-GO):**
   - *Evidence (RF-004, RF-005):* `AGPL-3.0`, last released in Feb 2022 (`v20022022`), ships no TeX Live `.fmt` or package bundle, defaults to synchronous XHR against `https://texlive2.swiftlatex.com/`, contains an upstream bug in `PdfTeXEngine.js:237` (`setTexliveEndpoint` clears `this.latexWorker = undefined`), and failed local-only compilation in Chrome (`compileStatus=1`, `0` PDF bytes: `I can't find the format file 'swiftlatexpdftex.fmt'!`).

3. **Option C — Native-only (Tauri + local TeX) or TEX-export-only fallback (Not needed):**
   - *Rationale:* Only required if no browser compiler passed Gate 0; BusyTeX passed every Gate 0 requirement on Chrome, Edge, and Firefox.

## Decision and rationale
**Selected engine:** **TeXlyre BusyTeX** (`TeX Live 2026.0` / modular `texlive-basic` bundle, pinned in `experiments/compiler/busytex/manifest.json`) integrated strictly behind `src/modules/compiler/` with our hardened worker wrapper (shell-escape disabled, remote endpoint disabled, `worker.terminate()` cancellation).

BusyTeX is the only candidate that passed local-only compilation, offline Cache Storage startup, Unicode/A4/Letter extraction, runaway termination, and cross-browser Chrome/Edge/Firefox verification while meeting all Gate 0 timing and gzip size targets without requiring COOP/COEP headers.

## Consequences and mitigations
- **Positive:** Unblocks Phase 1 (`RF-012` onward) with a proven, single-adapter, offline-capable, static-host-compatible browser LaTeX engine.
- **License & distribution obligation:** Per `docs/adr/0004-compiler-licensing.md`, public distribution of ResumeForge with BusyTeX requires AGPL-3.0-compatible licensing, verbatim `LICENSE`/`NOTICE`/third-party notices, and a Corresponding Source offer pointing to pinned upstream sources and build scripts before public release.
- **Storage & memory:** Browser Cache Storage holds ~121.78 MiB raw (`76.60 MiB` gzip wire transfer); Phase 2/8 will implement storage quota checks, persistent-storage requests, and backup export recovery.
- **Non-Latin script scope:** MVP `pdfLaTeX` + `lmodern` supports Basic Latin, Latin-1 Supplement, and Latin Extended-A; unsupported scripts (Sinhala, Tamil, CJK, Arabic, etc.) surface explicit pre-compile warnings.
- **No vendor binaries in Git yet:** Keep `experiments/compiler/busytex/vendor/` gitignored until Phase 6/8 production asset packaging and release licensing are wired.

## Verification and revisit criteria
- Verified by `RF-002`–`RF-011` evidence in `docs/evidence/compiler-poc.md` and guarded by `tests/compiler-selection-gate.test.mjs`, `tests/busytex-manifest.test.mjs`, `tests/busytex-spike.test.mjs`, `tests/busytex-offline.test.mjs`, `tests/busytex-benchmark-cancel.test.mjs`, and `tests/unicode-script-scope.test.mjs`.
- Revisit if a browser update breaks Emscripten/BusyTeX WASM execution, if upstream licensing changes, or if non-Latin script support becomes an MVP requirement requiring XeTeX/LuaHBTeX and additional font bundles.
