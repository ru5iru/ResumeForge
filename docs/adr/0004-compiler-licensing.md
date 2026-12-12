# ADR-0004 — Browser Compiler, TeX Package, and Font Licensing

- Status: Accepted
- Date: 2026-12-04
- Related task: RF-003
- Owner approval: Approved by repository owner on 2026-12-04 (Option A — AGPL-3.0-compatible licensing for SwiftLaTeX and TeXlyre BusyTeX, LPPL-1.3c TeX packages, GFL-1.0 Latin Modern fonts, and Apache-2.0 PDF.js with the Corresponding Source and attribution plan below).
- Supersedes: None

## Context and constraints
ResumeForge is a browser-first, local-only LaTeX resume builder with no backend. Before pinning or downloading any WebAssembly TeX engine assets in Gate 0 (RF-004–RF-010), RF-003 requires auditing exact upstream revisions, license texts, redistribution obligations, and a source-distribution plan for both browser compiler candidates (SwiftLaTeX and TeXlyre BusyTeX), as well as the TeX packages and fonts required by `fixtures/sample-resume.tex`.

No application-wide distribution license has been chosen yet for ResumeForge (`docs/THIRD_PARTY.md`). Unapproved binaries must not be committed or redistributed.

### Audited Upstream Revisions and Licenses (2026-12-04)

| Component | Upstream Repository / Source | Exact Audited Revision | Verified License (SPDX / Upstream) | Key Obligations |
|---|---|---|---|---|
| SwiftLaTeX | https://github.com/SwiftLaTeX/SwiftLaTeX | `master` @ `87dfb950eb9c8e9dcd4ee2a3ac97fbbbacfc618a` (2024-06-18); latest release `v20022022` (2022-02-20, `20-02-2022.zip`) | `AGPL-3.0` (`LICENSE` blob SHA `0ad25db4bd1d86c452db3f9602ccdbe172438f52`; Copyright SwiftLab 2018–2022) | Strong network copyleft (AGPL-3.0 §13): distributing or hosting requires offering Corresponding Source under AGPL-3.0, retaining copyright/license notices, and stating modifications. |
| TeXlyre BusyTeX | https://github.com/TeXlyre/texlyre-busytex | `main` @ `61b83cde2836d42cf941f6559d36c9678d52cbf2` (2026-10-16); npm `1.4.1`; release `assets-v1.4.1` (`busytex-assets.tar.gz`) | `AGPL-3.0-or-later` (`package.json` + `LICENSE` blob SHA `0ad25db4bd1d86c452db3f9602ccdbe172438f52`) | Same AGPL-3.0 §13 Corresponding Source and notice obligations; builds on TeX Live 2026. |
| TeXlyre BusyTeX Build | https://github.com/TeXlyre/texlyre-busytex-build | `main` @ `d45c17bf9e9cff60b1092024730561b51777d453` (2026-10-16); releases `v2026.1.0`, `texlive-full-2026.1.0`, `build_wasm_46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86_31802832436_1` | `AGPL-3.0` (`LICENSE` blob SHA `0ad25db4bd1d86c452db3f9602ccdbe172438f52` + `NOTICE` attributing upstream BusyTeX as MIT and TeXlyre modifications as AGPL-3.0) | Same AGPL-3.0 Corresponding Source + `NOTICE` preservation. |
| Upstream BusyTeX (reference) | https://github.com/busytex/busytex | `main` @ `2beec8babad2f00b0429b548f51afcbcd8a53eb4` (2026-11-01) | No root `LICENSE` file in repo (attributed as MIT in TeXlyre `NOTICE`) | Unverified standalone grant without explicit upstream LICENSE file; compiled pdfTeX WASM still carries GPL-2.0-or-later engine obligations. |
| pdfTeX engine | CTAN `pdftex` | TeX Live distribution | `GPL-2.0-or-later` (CTAN `gpl`) + Knuth TeX / LGPL Kpathsea | Corresponding source required when distributing compiled binaries; compatible with AGPL-3.0 when combined under GPLv3/AGPLv3 terms. |
| XeTeX engine | CTAN `xetex` | TeX Live distribution | `MIT` / `X11` (CTAN `x11`) + ICU/FreeType/HarfBuzz/Graphite2 | Permissive attribution/notice preservation. |
| LaTeX Base (`article`, `fontenc`, `inputenc`) | CTAN `latex-base` | 2026-11-01 | `LPPL-1.3c` (CTAN `lppl1.3c`) | Free redistribution; must not distribute modified files under original filenames without renaming. |
| `geometry` | CTAN `geometry` | `6.3a` (2026-11-24) | `LPPL-1.3c` (CTAN `lppl1.3c`) | Same LPPL-1.3c rename-if-modified and notice obligations. |
| `hyperref` | CTAN `hyperref` | `7.01u` (2026-12-01) | `LPPL-1.3` (CTAN `lppl1.3`) | Same LPPL-1.3 rename-if-modified and notice obligations. |
| Latin Modern fonts (`lmodern`) | CTAN `lm` | `2.005` | `GUST Font License 1.0` (CTAN `gfl`, LPPL-derived) | Free redistribution and PDF embedding; user-generated PDFs are not copyleft-encumbered; include license/manifest with font files and rename if modified. |
| PDF.js (verification/preview) | https://github.com/mozilla/pdf.js | Supporting library (not yet installed) | `Apache-2.0` | Permissive notice preservation; compatible with AGPL-3.0. |

### Key Finding
**Both browser compiler candidates (SwiftLaTeX and TeXlyre BusyTeX) are licensed under `AGPL-3.0`.** Neither candidate provides a permissive (MIT/Apache/BSD) browser TeX distribution. Furthermore, any compiled pdfTeX WebAssembly binary includes GPL-2.0-or-later TeX Live engine code.

## Options considered
1. **Option A — Approve AGPL-3.0-compatible licensing for Gate 0 evaluation and MVP distribution (Recommended):**
   - *Benefits:* Unblocks both SwiftLaTeX (RF-004/RF-005) and TeXlyre BusyTeX (RF-006/RF-007) for Gate 0 evaluation and allows shipping the winning browser compiler in a public open-source PWA (including GitHub Pages) with full compliance. LPPL-1.3c packages, GFL-1.0 Latin Modern fonts, Apache-2.0 PDF.js, and MIT/Apache/ISC/BSD starter npm dependencies are all compatible with distributing ResumeForge under AGPL-3.0.
   - *Costs:* Publicly hosting or distributing ResumeForge with either engine requires licensing the combined distributed application under AGPL-3.0-compatible terms and honoring AGPL-3.0 §13 Corresponding Source obligations. Prevents closed-source proprietary redistribution of the combined web application.
2. **Option B — Approve local-only Gate 0 PoC evaluation of both AGPL-3.0 candidates; defer public distribution license decision to ADR-002 (RF-011):**
   - *Benefits:* Unblocks RF-004–RF-010 locally without committing to an application-wide AGPL-3.0 license before proving whether either engine meets technical offline/size/speed targets. No AGPL binaries are published to GitHub Pages or public releases during Gate 0.
   - *Costs:* Does not resolve public distribution licensing until RF-011; if AGPL-3.0 is later rejected, Gate 0 browser spikes would be discarded in favor of a custom build or native/TEX-only scope.
3. **Option C — Reject AGPL-3.0 entirely (No-Go for SwiftLaTeX and TeXlyre BusyTeX):**
   - *Benefits:* Keeps ResumeForge free of AGPL-3.0 obligations.
   - *Costs:* Immediately disqualifies both planned browser compiler candidates. Requires owner-approved roadmap change to either (i) build and maintain a custom non-AGPL WASM TeX toolchain from upstream TeX Live (still carrying GPL-2.0-or-later source obligations for pdfTeX) or (ii) drop browser PDF compilation in favor of native local TeX or TEX-only export.

## Decision and rationale
**Accepted decision (Option A):** Approve AGPL-3.0-compatible evaluation and distribution for both SwiftLaTeX and TeXlyre BusyTeX (together with LPPL-1.3c TeX packages, GFL-1.0 Latin Modern fonts, and Apache-2.0 PDF.js) under the Source-Distribution and Compliance Plan below. Because both viable browser TeX candidates are AGPL-3.0, accepting AGPL-3.0 compatibility for the browser compiler layer (and adopting a clear Corresponding Source and third-party notice plan) is the lowest-friction path to evaluating and shipping a real local-first browser LaTeX compiler without building a custom WASM TeX distribution from scratch.

Final engine selection between SwiftLaTeX and TeXlyre BusyTeX remains strictly deferred to **ADR-002** in RF-011 after technical, offline, Unicode, and cancellation spikes complete.

### Source-Distribution and Compliance Plan
1. **License & notice bundle:** Ship verbatim `AGPL-3.0` text, upstream `NOTICE` files, and third-party attributions (`LPPL-1.3c`, `GFL-1.0`, `Apache-2.0`, `MIT`, `ISC`, `BSD-3-Clause`) in the repository and in-app attribution view (`THIRD_PARTY_NOTICES.txt` / Settings).
2. **Corresponding Source offer (AGPL-3.0 §13):** Record exact upstream commit SHAs, release tags, build-script repository URLs, and SHA-256 asset manifests (RF-004/RF-006). Provide a prominent, working link to ResumeForge's public source repository and pinned compiler build scripts in the deployed UI and release notes.
3. **Unmodified TeX packages and fonts:** Distribute `latex-base`, `geometry`, `hyperref`, and `lmodern` unmodified under their upstream LPPL-1.3c / GFL-1.0 terms with manifests preserved; never rename or strip copyright headers.
4. **Adapter isolation:** Keep all compiler bindings behind `src/modules/compiler/` so the engine can be replaced if future licensing or maintenance requirements change.
5. **No unapproved redistribution during Gate 0:** Keep Gate 0 spike assets under `experiments/compiler/` (local-only) and never deploy compiler binaries to GitHub Pages until ADR-002 and the RF-011/release gates are signed off.
6. **Generated user PDFs:** Document clearly that user-authored resumes compiled to PDF remain the user's own work; GFL-1.0 explicitly allows embedding Latin Modern fonts in documents without copyleft restriction on document content.

## Consequences and mitigations
- **Positive:** Unblocks Gate 0 compiler pinning and browser spikes (RF-004–RF-010) with verified legal provenance and zero hidden license surprises.
- **Negative:** Distributing the finished browser app with either SwiftLaTeX or TeXlyre BusyTeX requires AGPL-3.0 compliance (open-source Corresponding Source for the hosted/distributed app). Note also that SwiftLaTeX's last release was in 2022 (`v20022022`), whereas TeXlyre BusyTeX is actively maintained on TeX Live 2026 (`assets-v1.4.1`) but includes a browser shell-escape feature that must remain disabled in ResumeForge.
- **Mitigation:** Application license **`AGPL-3.0-or-later`** confirmed by repository owner on 2026-12-12 (`RF-197`); verbatim `LICENSE`, `NOTICE`, and `THIRD_PARTY_NOTICES` ship in both the repository root and `public/` for the deployed site with a Corresponding Source offer pointing to `https://github.com/ru5iru/ResumeForge`. Perform legal review before any commercial distribution (`docs/THIRD_PARTY.md`).

## Verification and revisit criteria
- Verified by `tests/compiler-license-audit.test.mjs` (ensuring exact revisions, SPDX identifiers, obligations, and source-distribution plan remain recorded and consistent across `docs/adr/0004-compiler-licensing.md`, `docs/THIRD_PARTY.md`, and `docs/evidence/compiler-poc.md`).
- Revisit in RF-011 (ADR-002) once technical feasibility spikes finish, or immediately if an upstream repository changes license or a new permissive browser TeX engine emerges.
