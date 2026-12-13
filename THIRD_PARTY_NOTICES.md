# Third-Party Notices

ResumeForge is a browser-first, local-first LaTeX resume builder licensed under **`AGPL-3.0-or-later`** (see `LICENSE` and `NOTICE`). The tables below list all direct runtime dependencies and approved browser compiler components shipped with the application, along with their SPDX licenses and Corresponding Source references.

## Direct Runtime Dependencies

| Package | Version Range | SPDX License | Purpose |
|---|---|---|---|
| `@codemirror/commands` | `^6.11.2` | `MIT` | Keyboard editing commands and undo/redo history for LaTeX source editor |
| `@codemirror/language` | `^6.13.1` | `MIT` | LaTeX stream language syntax highlighting |
| `@codemirror/state` | `^6.7.6` | `MIT` | Immutable editor document state and transactions |
| `@codemirror/view` | `^6.44.2` | `MIT` | CodeMirror 6 DOM view and line numbers |
| `@lezer/highlight` | `1.2.5` | `MIT` | Syntax-highlight tags and theme-token highlight style for the LaTeX source editor |
| `dexie` | `^4.4.7` | `Apache-2.0` | Local IndexedDB schema, migrations, and atomic transactions |
| `pdfjs-dist` | `^6.5.438` | `Apache-2.0` | Offline PDF canvas rendering and ATS text/geometry extraction |
| `react` | `^19.2.0` | `MIT` | UI component library |
| `react-dom` | `^19.2.0` | `MIT` | React DOM renderer |
| `react-hook-form` | `^7.93.0` | `MIT` | Structured resume form state management |
| `react-router` | `^8.5.3` | `MIT` | Client-side HashRouter navigation |
| `zod` | `^4.6.7` | `MIT` | Strict runtime schema validation for resumes, backups, and manifests |
| `zustand` | `^5.1.0` | `MIT` | Client-side workspace state management |

## Browser LaTeX Compiler Assets (TeXlyre BusyTeX / TeX Live 2026.0)

Browser-based LaTeX compilation uses the owner-approved TeXlyre BusyTeX WebAssembly and TeX Live `texlive-basic` package bundle governed by `docs/adr/0004-compiler-licensing.md` (`RF-003`, `RF-197`) and `docs/adr/0002-compiler-selection.md` (`RF-011`).

| Component | Upstream Source | Pinned Revision | SPDX License |
|---|---|---|---|
| TeXlyre BusyTeX | https://github.com/TeXlyre/texlyre-busytex | `61b83cde2836d42cf941f6559d36c9678d52cbf2` | `AGPL-3.0-or-later` |
| TeXlyre BusyTeX Build | https://github.com/TeXlyre/texlyre-busytex-build | `build_wasm_46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86_31802832436_1` (`46ebb6216a5c1fe63dd1dc885831d1a8cef2dc86`) | `AGPL-3.0` |
| pdfTeX engine | CTAN `pdftex` (TeX Live 2026.0) | TeX Live `2026.0` | `GPL-2.0-or-later` |
| LaTeX Base, `geometry`, `hyperref` | CTAN | Unmodified TeX Live `2026.0` | `LPPL-1.3c` / `LPPL-1.3` |
| Latin Modern fonts (`lmodern`) | CTAN `lm` | `2.005` (unmodified) | `GUST Font License 1.0` |

## Corresponding Source Offer (AGPL-3.0 §13)

Complete Corresponding Source for ResumeForge and its pinned compiler asset manifests is publicly available at https://github.com/ru5iru/ResumeForge. User-authored resumes compiled to PDF remain the user's own work.
