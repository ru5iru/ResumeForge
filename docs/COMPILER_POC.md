# Gate 0 — browser compiler proof of concept

**Mandatory before production feature development.** Native sample compilation is a baseline only. Browser-only compilation is technically plausible but not yet proven for this repository.

## Candidates and references

- SwiftLaTeX: https://github.com/SwiftLaTeX/SwiftLaTeX — browser pdfTeX/XeTeX engines; documentation exposes package endpoint configuration. Inspect exact engine revision, license and remote fetch behavior.
- TeXlyre BusyTeX: https://github.com/TeXlyre/texlyre-busytex and https://github.com/TeXlyre/texlyre-busytex-build — WebAssembly engine/API and build assets; upstream identifies AGPL-3.0 for TeXlyre implementation. Do not assume upstream MIT portions cover the distribution.
- PDF.js: https://mozilla.github.io/pdf.js/ — browser PDF preview/extraction.
- Vite requirements: https://vite.dev/guide/.

The references were checked during starter preparation. Exact vendor versions, binaries and fonts are not included. License compatibility requires owner decision; use `docs/THIRD_PARTY.md`.

## Procedure

1. Complete RF-001 and RF-002. Work only with synthetic fixtures. Resolve license obligations before acquiring/redistributing assets. Create one spike per candidate under `experiments/compiler/`; do not mix candidate code with production UI.
2. Download exact approved artifacts from official releases/builds; record SHA-256, engine, TeX distribution, packages/fonts and sizes in manifest. Serve locally/same origin. Inspect package resolver and disable remote fallback; if unavailable document as blocker.
3. Compile `fixtures/sample-resume.tex`. Its native pdfTeX preamble is a baseline; for XeTeX adjust only the preamble/Unicode mapping as needed and record variant. The content and expected anchors must remain unchanged. Use PDF.js to open bytes and extract text. Compare anchor order and symbols from `fixtures/expected-text.json`.
4. Add accented Latin names, ligatures, punctuation, C++, C#, R&D and percent; verify no missing glyph warnings. Test A4/Letter, multi-page and long bullets. Sinhala/Tamil or other scripts are exploratory only unless explicitly supported and tested.
5. Capture network requests during initialization and compile. After verified assets are installed/cached, disable network and repeat; test clean offline startup of installed production spike. No user content or third-party connections. Record missing package errors without fetching remotely.
6. Compile invalid and runaway TeX; cancel/timeout worker, then reinitialize and compile valid fixture. Inspect worker isolation, VFS, no shell escape, no external files or URLs, narrow CSP and actual runtime needs.
7. Benchmark each candidate: asset bytes, cold init, first compile and five warm runs (median/max); browser memory observations, device specs and log/error behavior. Suggested gate target <=100 MiB initial engine/package assets, warm p50 <=5s, max <=15s for normal 1–2 page sample, cold init <=90s. These targets may be revised with evidence/owner approval. Test on representative Windows desktop Chrome and Edge; record Firefox results separately.
8. Complete evidence table, select candidate, record ADR-002, lock exact asset manifest and verify obligations. Do not commit vendor binaries until approved. If neither passes, stop: consider native Tauri + local installed/bundled TeX with separate security/licensing review, or reduce scope to TEX export only with explicit user approval. Never introduce cloud compilation silently.

## Evidence required

| Candidate/revision | License approved | PDF/extraction | Unicode | Offline/no network | Cancel/recover | size / timings | browser | conclusion |
|---|---|---|---|---|---|---|---|---|
| SwiftLaTeX | pending | pending | pending | pending | pending | pending | pending | pending |
| BusyTeX | pending | pending | pending | pending | pending | pending | pending | pending |

Save commands, screenshots/trace paths (synthetic only), fixture hash and date in `docs/evidence/compiler-poc.md`. Owner signs off before RF-012.
