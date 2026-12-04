# Test strategy and quality gates

Starter: dependency-free Node tests and plan checker; native pdfLaTeX smoke test optional. Later Vitest for pure units and adapters; Playwright for browser integration, offline and end-to-end. Do not claim test execution without actual results.

| Layer | Coverage |
|---|---|
| Domain | Schema, partial dates, optional fields, stable IDs, ordering, invalid links |
| Parser | labeled/sparse/ambiguous, BOM/CRLF, punctuation, Unicode, unknown lines, no fabricated facts |
| Template | all special characters, URLs, hidden/empty, four templates, A4/Letter, long bullets |
| Storage | CRUD, migrations, snapshots, compare-and-set, two tabs, quota, restore rollback |
| Compiler | real browser fixture, invalid source, missing package, timeout/cancel, stale response, recovery, offline |
| PDF/ATS | real bytes, text anchors, extraction order, glyphs, image-only, missing/duplicate text, geometry limitations |
| UI | manual/raw/TXT paths, review, autosave, custom override guard, preview freshness, downloads, keyboard |
| Privacy/PWA | network interception, no third-party traffic, cached offline cold start, update and storage preservation |

## Required E2E journeys

E2E-01 manual → generate → PDF/TEX export matching hashes; E2E-02 paste → review ambiguities → save; E2E-03 TXT → edit → switch all templates; E2E-04 custom source → compile failure → correct → restore; E2E-05 rapid edits/cancel/stale responses; E2E-06 restart/autosave/recovery; E2E-07 backup/restore and invalid rollback; E2E-08 offline installed production build → edit/compile/export/reopen; E2E-09 multi-tab conflict; E2E-10 privacy and malicious inputs. Run Chromium in CI; target current Chrome and Edge on Windows real desktop; Firefox browser mode compatibility recorded. Native installation optional post-MVP.

Each task: focused regression + acceptance evidence. CI: install with npm ci, plan check, format, lint, typecheck, unit, build, Playwright. Tests requiring compiler must use approved local assets; never mask real compiler failures with mocked success in release gate. Retain sanitized traces, logs and browser/version metadata. Coverage target >=85% for pure domain/parser/escaping/ATS rules (proposed), critical behavior coverage mandatory regardless of percentage. A test is not done if skipped; report skips and justify. Do not weaken assertions to make CI pass. Release requires all blocking tasks, green CI and manual gates.
