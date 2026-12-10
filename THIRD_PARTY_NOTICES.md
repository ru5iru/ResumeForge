# Third-Party Notices

ResumeForge is a browser-first, offline-capable LaTeX resume builder. The table below lists all direct runtime dependencies shipped in the client application bundle, along with their SPDX licenses and audit status (`npm audit --audit-level=high`: 0 vulnerabilities as of 2026-12-10).

## Direct Runtime Dependencies

| Package | Version Range | SPDX License | Purpose |
|---|---|---|---|
| `@codemirror/commands` | `^6.11.2` | `MIT` | Keyboard editing commands and undo/redo history for LaTeX source editor |
| `@codemirror/language` | `^6.13.1` | `MIT` | LaTeX stream language syntax highlighting |
| `@codemirror/state` | `^6.7.6` | `MIT` | Immutable editor document state and transactions |
| `@codemirror/view` | `^6.44.2` | `MIT` | CodeMirror 6 DOM view and line numbers |
| `dexie` | `^4.4.7` | `Apache-2.0` | Local IndexedDB schema, migrations, and atomic transactions |
| `pdfjs-dist` | `^6.5.438` | `Apache-2.0` | Offline PDF canvas rendering and ATS text/geometry extraction |
| `react` | `^19.2.0` | `MIT` | UI component library |
| `react-dom` | `^19.2.0` | `MIT` | React DOM renderer |
| `react-hook-form` | `^7.93.0` | `MIT` | Structured resume form state management |
| `react-router` | `^8.5.3` | `MIT` | Client-side HashRouter navigation |
| `zod` | `^4.6.7` | `MIT` | Strict runtime schema validation for resumes, backups, and manifests |
| `zustand` | `^5.1.0` | `MIT` | Client-side workspace state management |

## Browser LaTeX Compiler Assets (BusyTeX / TeX Live)

Browser-based LaTeX compilation uses approved local BusyTeX WebAssembly and TeX Live package bundles governed by the owner-approved compiler license audit in `docs/adr/ADR-0001-compiler-license-audit.md` (`RF-003`). No unapproved binaries or remote CDN compiler bundles are redistributed.
