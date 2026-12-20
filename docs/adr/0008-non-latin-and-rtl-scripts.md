# ADR-0008 — Non-Latin and right-to-left (RTL) script support in the browser compiler

- Status: Accepted
- Date: 2026-12-20
- Related task: RF-291, RF-302 (records: `docs/evidence/RF-291.md`, `docs/evidence/RF-302.md`; builds on `ADR-0002`, `ADR-0004`, and `RF-288`)
- Owner approval: Approved by owner on 2026-12-20 (`RF-302`) — NO-GO for MVP / `v1.0.0` core browser bundle; revisit post-MVP if optional script packs or native Tauri integration are prioritized.
- Supersedes: None (addendum to `ADR-0002`)

## Context and constraints

`ADR-0002` selected BusyTeX (`pdfLaTeX` + `T1` + `lmodern`) as ResumeForge's offline browser compiler, scoping built-in PDF compilation to Basic Latin, Latin-1 Supplement, Latin Extended-A, and mapped resume symbols. `RF-288` empirically confirmed that even Latin Extended-B stacked tones (`ǖ ǘ ǚ ǜ`) and Vietnamese (`T5`/`vntex`) are unsupported by the staged `texlive-basic` bundle.

`RF-291` investigates whether adding browser-side compilation for **Sinhala, Tamil, Devanagari, Arabic, and Hebrew** via XeTeX or LuaTeX (`luahbtex`) + OpenType/TrueType fonts is feasible for ResumeForge.

### Verbatim inventory of the current staged BusyTeX bundle (`public/compiler/busytex/`)

Direct inspection of `public/compiler/busytex/manifest.json` (`127.69 MB` total across 6 assets: `32.51 MB` `busytex.wasm`, `92.79 MB` `texlive-basic.data`, `2.09 MB` `texlive-basic.js`, `0.31 MB` JS glue) and all `7,185` indexed files in `texlive-basic.js` establishes:

1. **Engine formats present**: `pdflatex.fmt`, `xelatex.fmt`, and `luahblatex.fmt` (`luahbtex` with HarfBuzz) exist in `texlive-basic.data`, and `busytex_pipeline.js` references `pdflatex`, `xelatex`, and `lualatex`.
2. **Required LaTeX packages absent (`0` matches in `texlive-basic.js`)**:
   - `fontspec.sty`: **absent** (`0` files)
   - `bidi.sty`: **absent** (`0` files; only `babel-bidi-basic.lua` and Unicode Bidi data tables exist, not the `bidi` package)
   - `polyglossia.sty`: **absent** (`0` files)
   - `t5enc.def` (`vntex` for Vietnamese): **absent** (`0` files)
3. **Non-Latin fonts absent (`0` matches for target scripts)**:
   - Only `73` `.otf` files exist across 2 directories: `/texlive/texmf-dist/fonts/opentype/public/lm` (Latin Modern) and `/texlive/texmf-dist/fonts/opentype/public/philokalia` (Greek).
   - Only `1` `.ttf` file exists: `/texlive/texmf-dist/fonts/truetype/public/luacensor/Redacted-Regular.ttf`.
   - Zero OpenType/TrueType fonts exist for Sinhala, Tamil, Devanagari, Arabic, or Hebrew. (Babel locale `.tex` metadata files such as `babel-sinhala.tex`, `babel-tamil.tex`, `babel-arabic-eg.tex`, and `babel-hebrew.tex` exist, but cannot shape or render glyphs without `fontspec.sty`, `bidi.sty`, and script fonts.)

### Added download size estimate

- Current bundle: **127.69 MB** uncompressed.
- Custom TeX macro preload pack (`fontspec`, `bidi`, `polyglossia`, `luaotfload`/`xunicode` dependencies): **~1.5–4 MB** uncompressed.
- Minimal Regular + Bold OpenType/TrueType font set (Google Noto Sans family) for the 5 target scripts:
  - `Noto Sans Sinhala` (~0.4 MB)
  - `Noto Sans Tamil` (~0.15 MB)
  - `Noto Sans Devanagari` (~0.5 MB)
  - `Noto Sans Arabic` (~0.4 MB)
  - `Noto Sans Hebrew` (~0.1 MB)
  - Subtotal for 5 scripts (Regular + Bold): **~3–5 MB** (growing to **~15–25 MB** if Serif + Sans + variable weights + `luaotfload` font database cache are pre-built; CJK would add 15–35 MB per script if requested later).
- Maintenance & hosting cost: Requires maintaining a custom BusyTeX/Emscripten `file_packager` pipeline (diverging from upstream `texlive-basic`), updating `manifest.json` SHA-256 verification and service-worker precaching, and absorbing noticeably slower `luahblatex`/`xelatex` first-compile and font-cache initialization times in WebAssembly.

### Font and package licensing

- **Google Noto Fonts**: **SIL Open Font License 1.1 (OFL-1.1)** — permissive, allows bundling and redistribution with copyright/license notice and Reserved Font Name compliance; compatible with ResumeForge's MIT app code and AGPL-3.0 BusyTeX worker boundary (`ADR-0004`), but requires explicit owner approval and additions to `THIRD_PARTY.md` / `THIRD_PARTY_NOTICES.txt`.
- **LaTeX packages (`fontspec`, `bidi`, `polyglossia`)**: **LPPL 1.3c** — compatible with TeX Live redistribution under the same notice requirements.

### ATS text extraction behavior (sample analysis)

- **Live compile in current bundle**: Fails immediately (`! LaTeX Error: File 'fontspec.sty' not found`) because neither `fontspec.sty` nor non-Latin fonts are staged.
- **Known PDF/ATS extraction behavior even with XeLaTeX/LuaHBLaTeX + Noto fonts**:
  - **RTL (Arabic, Hebrew)**: PDF content streams emit glyphs in visual order. PDF.js (`extractPdfTextByPage`) and Poppler `pdftotext` differ in BiDi reordering heuristics, frequently producing reversed words or scrambled mixed LTR/RTL lines (e.g., English dates/emails inline with Arabic/Hebrew headings).
  - **Indic complex scripts (Sinhala, Tamil, Devanagari)**: Pre-base vowel signs (e.g., Sinhala `kombuva` ෙ, Devanagari short `i` ि) and ligature conjuncts are placed visually before the consonant in PDF glyph streams. Without PDF `/ActualText` tagging (`pdfmanagement-testphase` / `tagpdf`, which `RF-268` already proved is absent from BusyTeX), PDF.js extracts visual glyph order rather than logical Unicode text, causing false-negative completeness and reading-order failures in ResumeForge's deterministic ATS checker.

## Decision (Recommendation)

**NO-GO for MVP and the current browser-only BusyTeX bundle.**

1. Keep `pdfLaTeX` + `T1` + `lmodern` (`ADR-0002`) as the sole built-in browser compiler.
2. Keep pre-compile named script warnings (`RF-200`, `RF-288`) and keep `.tex` export preserving all UTF-8 text verbatim so users authoring Sinhala, Tamil, Devanagari, Arabic, or Hebrew resumes can compile locally with desktop XeLaTeX/LuaLaTeX.
3. Do not ship a custom `texlive-basic` fork, `fontspec`/`bidi` pack, or SIL OFL font bundle in the core PWA download.

## Consequences

- **Positive**: Preserves upstream BusyTeX reproducibility, avoids adding custom Emscripten packaging maintenance, avoids slower `luahblatex`/`xelatex` cold-start penalties on low-end devices, avoids introducing new third-party font licenses without owner sign-off, and keeps ATS readability checks truthful and deterministic.
- **Negative**: Users needing Sinhala, Tamil, Devanagari, Arabic, Hebrew, or Vietnamese PDFs cannot compile those scripts directly inside the browser PWA and must use **Export .tex** with a local TeX installation.
- **Reversibility / Post-MVP path**: Revisit only if the owner approves either (a) an optional, opt-in downloadable script/font preload pack served alongside `texlive-basic` (with BiDi/Indic-aware ATS checker updates and `THIRD_PARTY.md` OFL-1.1 notices), or (b) post-MVP native desktop integration (`ADR-0005` Tauri) invoking a user's local XeLaTeX/LuaLaTeX toolchain.
