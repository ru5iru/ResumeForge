# Changelog

All notable changes to ResumeForge are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning.

## [Unreleased]

### Added
- **Attribution badge (`RF-336`):** A small "Built by RR." badge at the bottom right, with a close button. It is bundled with the app (no external script, no network request until clicked) and sits above the editor's Preview PDF bar on phones. It uses the opposite colour theme to the app (light in dark mode, dark in light mode) and follows theme changes (`RF-337`).

## [1.1.0] - 2026-12-28

Changes since 1.0.0 (`RF-303`–`RF-335`). Backups made with custom spacing, colours or a photo need this version or newer to restore.

### Added
- **Five more templates (`RF-316`–`RF-319`):** **Photo header**, **Photo sidebar**, **Europass-style CV**, **Executive** and **Creative**, bringing the total to twelve. Each has a compiled thumbnail and guidance; Photo sidebar and Europass-style are two-column and say so.
- **Optional headshot (`RF-312`–`RF-315`):** Choose, crop, describe (alt text) and remove a photo under Contact. It is cropped and re-saved in the browser, which removes camera and location metadata, and is printed only by Photo header, Photo sidebar and Europass-style.
- **Design controls (`RF-304`, `RF-306`, `RF-307`, `RF-321`):** Custom spacing between lines, paragraphs, sections, entries and bullets; spacing by section; extra space below headings; page background, text and heading colours with a 4.5:1 contrast check; a page-count and fit hint.
- **Reopen the getting-started checklist (`RF-323`):** A **Show getting started** button replaces the checklist after **Hide**.

### Changed
- **Quieter header and footer (`RF-334`):** The "local-only" badge, the licence name and the "No cloud backend · No telemetry · Zero external fonts" line are removed. The licence, notice and third-party links remain in the footer.
- **Compact editor chrome and a rebuilt Create page (`RF-303`):** Wide-screen layout, one-row header from 1366 px, slimmer checklist strip, new colour states.
- **Templates page needs a target (`RF-320`):** With several resumes, nothing is selected until you choose which resume the template applies to.
- **Offline status UI loads after first paint (`RF-308`)**, CI runs once per change (`RF-309`), shorter helper text on several pages (`RF-305`), and the editor header stays on one row from 1366 px (`RF-311`).

### Fixed
- **Forced-colours polish (`RF-310`):** Current page, hover outline and swatch colours stay visible in Windows High Contrast.
- **Dark theme contrast on hovered cards (`RF-322`):** Muted text on a hovered Dashboard card is now at least 4.5:1.
- **Narrow screens and empty Templates page (`RF-325`):** Section order shows full names at 390 px (the move buttons become icons), and the Templates page no longer marks a template Selected when there is no resume.
- **Clearer messages (`RF-326`):** Offline before the compiler is downloaded no longer says a connection was lost, and the unsupported-script message is shown once.
- **Low-resolution photo hint (`RF-327`):** The crop step says when the chosen crop is too small to print sharply; you can still use it.
- **Header and spacing (`RF-329`, `RF-330`):** Between 640 and 1365 px the editor header is two even rows. Languages, Achievements, Publications and custom sections no longer leave an extra gap under the heading in any template (this changes the PDF of existing resumes the next time they compile; ADR-0013).
- **Spacing and wrapping polish (`RF-333`, `RF-334`):** The ATS check and LaTeX source panels now have the same padding as the review notes, the Settings version-history rows wrap below the title on phones, and footer links are at least 24 px tall.
- **Clearer section titles and checklist feedback (`RF-334`):** Version history and LaTeX source show their title once, and the checklist's Preview and Export steps briefly outline the target pane so the click visibly does something.
- **Bundle size budget (`RF-328`):** Unused zod JSON-Schema code is left out of production builds and the size budget is now checked after the build in CI.

## [1.0.0] - 2026-12-20

First public stable release of ResumeForge (Phase 0–23 complete; `RF-001`–`RF-302`, excluding historically superseded `RF-005`).

### Added
- **Seven ATS-oriented LaTeX templates (`RF-268`–`RF-276`):** Added **Compact**, **Technical**, and **Entry-level** alongside **Classic**, **Modern**, **Professional**, and **Academic**, with real compiled PDF thumbnails, `Best for` / `Length` / `Density` guidance, reversible recommended section ordering, per-template option manifests, and contrast-checked accent colours (`None`, `Navy`, `Slate`, `Forest`, `Burgundy`).
- **Volunteering & leadership + light resume variants (`RF-277`–`RF-279`):** Added a structured `Volunteering & Leadership` section and one-click `Create variant` for tailoring resumes to target roles.
- **Deterministic writing advisories & richer import (`RF-281`–`RF-285`):** Added local, dismissible writing review notes (duplicates, punctuation, bullet length, date consistency, tense), deterministic JSON Resume `.json` import, unlabeled experience suggestions, and a getting-started checklist.
- **Plain-text export, locale paper default & print guidance (`RF-286`–`RF-287`):** Added **Download plain text** (`.txt`) for application portals, locale-based `Letter`/`A4` defaults for new resumes, and PDF print guidance.
- **Per-resume document language & date style (`RF-289`–`RF-290`):** Added per-resume `language` (`English`, `Español`, `Français`, `Deutsch`, `Português`) localising PDF headings, months, `Present`, `Grade`, and `Technologies`, plus `dateStyle` (`Mon YYYY` or `MM/YYYY`).
- **Faster session verification & resumable staged compiler download (`RF-293`–`RF-294`):** Cached successful `manifest.json` SHA-256 verification per session, moved large-buffer hashing off the main thread, streamed MB download progress, and staged verified compiler assets so retries fetch only missing files.
- **Safari/iOS storage durability mitigation (`RF-296`):** Automatically requests persistent storage where supported and surfaces plain-language browser-specific eviction risk in the backup reminder.
- **Parallel CI, cross-browser smoke & release policy (`RF-297`–`RF-302`):** Parallelized CI into `checks` + 4 Chromium E2E shards + Firefox & WebKit smoke jobs (cutting median wall-clock from `8m 17s` to `~3m`), added `docs/DEVICE_AND_AT_PASS.md`, defined the versioning policy in `docs/RELEASE.md`, added `.github/workflows/release.yml`, and surfaced app version and short commit in Settings.

### Fixed
- **Harden assets, PDF metadata, headers and budget (`RF-258`):** The compiler refuses to start if any compiler file does not match its recorded checksum, exported PDFs carry the person's name as Title and Author, and the limits of GitHub Pages headers are documented.
- **Close CI and branch protection gaps (`RF-257`):** CI now installs poppler-utils and fails if the Poppler test is skipped, and smoke-tests the production build.
- **Fix minor navigation and accessibility issues (`RF-256`):** Templates default to the last-opened resume, unknown resume links show a plain not-found page, selected items stay visible in forced-colours mode, and a failed LaTeX editor download no longer takes down the editor.
- **Use multi-line bullet fields (`RF-255`):** Bullet and short description fields now grow with their text, so long entries are fully visible on phones.
- **Make restore, focus and undo consistent (`RF-254`):** Restoring a backup over an existing resume now also replaces its custom LaTeX, draft and compiled PDFs. Delete Undo takes keyboard focus and survives leaving the Dashboard, and removing an entry no longer drops focus.
- **Improve import pairing and keep review state (`RF-253`):** Importing a line written company first (for example tab-separated columns) now fills company and role correctly, each entry has a swap button, and leaving an import review asks first.
- **Use plain language for errors and empty states (`RF-252`):** Error messages, empty states and ATS results now use plain words: no decision-record IDs, engine names, template version numbers or internal terms such as canonical, artifact or snapshot.
- **Disclose the compiler download (`RF-251`):** The PDF compiler (about 125 MB) is no longer downloaded on first visit without asking. The size is stated, and it is downloaded when you choose Download compiler or compile a PDF.
- **Bring user documentation up to date (`RF-250`):** README, user guide and third-party review now describe the shipped app (BusyTeX compiler, offline use, version history, single-resume backup) and state the download size and current limits.
- **Remove the false ATS reading-order failure (`RF-249`):** The ATS reading-order check no longer fails a correct PDF (including the sample resume) just because a skill, job title or heading word also appears earlier in the text.
- **Fix phone overflow and the floating Preview button (`RF-248`):** Long resume titles no longer cause sideways scrolling on phones, and the editor's Preview PDF button now sits in its own bar instead of floating over form controls.
- **Stop saves racing into a false conflict (`RF-260`):** a Design-tab save made while an autosave was due no longer reports a false change from another tab.
- **Never print the resume title as the person's name (`RF-247`):** a blank full name no longer prints the private resume title in the PDF or .tex.
- **Confirm and preserve custom LaTeX before regenerating (`RF-246`):** replacing hand-edited LaTeX now asks first and saves it as a restorable version.
- **Keep valid edits when a field is invalid (`RF-245`):** an invalid field no longer lets a section switch, navigation, reload or update drop a form's edits silently.

### Changed
- **Truthful offline and compiler status (`RF-187`):** Replaced hard-coded `offlineReady: true` snapshots on Dashboard and Settings with a live Service Worker and Cache Storage probe; the UI now reports **Not available offline yet** until `RF-203`–`RF-204` ship, and inaccurate `WebAssembly` preview wording has been removed.
- **PDF character-loss guard (`RF-188`):** Added an interim guard to the local ASCII PDF generator that detects unencodable characters (such as `é`, `€`, or Sinhala), lists them explicitly, and blocks PDF export instead of silently dropping them (to be removed when BusyTeX ships in `RF-199`).
- **Dashboard cleanup (`RF-189`):** Removed starter developer scaffolding (`LaTeX proof-of-concept fixture`, `Local workspace capabilities` card, and the non-persisting `New resume dialog`) while keeping Create, Templates, and Settings links in the resume list header.
- **Documentation accuracy (`RF-190`):** Updated `README.md`, `docs/USER_GUIDE.md`, `CHANGELOG.md`, and `docs/RELEASE_CHECKLIST.md` to match current built-app behavior and document Known Issues tracked in `docs/AUDIT_FIX_PLAN.md`.
- **Safe application updates and install icons (`RF-205`):** A banner now offers a waiting new version; "Update now" saves pending edits, waits for any PDF compile, switches to the new build and reloads, while "Later" keeps working. Added PNG, maskable and Apple touch icons.
- **Rename resumes and export a single backup (`RF-206`):** Rename and Export backup buttons on every Dashboard card and in the editor header; names are validated and a single-resume backup restores into an empty profile.
- **Version history with restore (`RF-207`):** The editor sidebar can save named versions, compare one with the current resume and restore it; the replaced content is saved as a version first.
- **Resumes first on the Dashboard (`RF-208`):** The resume list now leads the page with search, sorting and local-time stamps; first-time visitors can create, import or open a sample in one click.
- **Editor Content, Design and Preview layout (`RF-209`):** The preview stays visible beside the editor on desktop, design controls live in their own tab, ATS and LaTeX panels collapse, section names wrap on phones, and the preview refreshes itself after the first compile.
- **Plain language and Undo (`RF-210`):** Internal identifiers, revision numbers, schema wording and UTC times are gone from the screens, and a removed entry, role, link, skill or custom section can be brought back with Undo.
- **Import page and real template previews (`RF-211`):** Importing a resume now has its own page and navigation item (old import links still work), and the template gallery shows page one of a real compiled sample resume instead of a drawing.
- **Editor accessibility (`RF-212`):** Button names now contain their visible text (Show/Hide, Move up/down, Previous page, Remove role), the Design panel headings are in order, LaTeX syntax colours meet contrast in both themes, bullet inputs no longer collapse in the narrow editor column, and axe reports zero violations on every route in light and dark.
- **Faster first load (`RF-213`):** The editor, LaTeX code editor, PDF viewer, templates, settings and import pages now download only when opened, cutting the first script from 1.17 MB to 539 KB; they still work offline, and a page that fails to download shows a clear Reload message.
- **Post-audit sign-off (`RF-214`):** Added regression journeys for offline reload, type-navigate-verify, import-then-inspect and PDF-text equality; refreshed the user guide and release checklist. The deployed-site run is pending the merge.

## [0.1.0] - 2026-12-10

### Added
- **Local-first browser architecture:** Browser-first React + TypeScript application with zero application backend, zero telemetry, and zero external runtime API calls.
- **IndexedDB storage & resilience:** Typed Dexie schema (`resumes`, `sourceOverrides`, `versions`, `artifacts`, `drafts`, `preferences`), optimistic revision locking, multi-tab conflict copy preservation, quota recovery exports, and fail-closed schema migrations.
- **Deterministic parser & guided import:** Rule-based raw text and `.txt` resume parser with unclassified review queue and zero fact invention.
- **Structured & Custom LaTeX editor:** Guided forms for Contact, Summary, Experience, Education, Skills, Projects, Certifications, and optional sections, plus direct LaTeX editing with a divergence guard.
- **Four ATS-friendly LaTeX templates:** Classic, Modern, Professional, and Academic templates with strict escaping and bounded typography/layout controls.
- **Compiler & offline modules (module-level foundation):** Worker-isolated BusyTeX compiler adapter (`src/modules/compiler`), Service Worker registration/precache/update helpers (`src/modules/offline`), and single-resume backup helpers (`src/modules/backup`). *Note: See Known Issues below — these modules are not yet wired into the live browser UI.*
- **Technical ATS readability validation:** PDF.js text extraction, contact readability, standard headings, reading order, text completeness, and layout/font heuristics (explicitly scoped to technical PDF readability only).
- **Full-workspace JSON backup & restore:** Full JSON backup/restore in Settings with transactional preview and plaintext warning.
- **Release hardening documentation:** End-user guide (`docs/USER_GUIDE.md`), static HTTPS deployment & rollback runbook (`docs/DEPLOYMENT_RUNBOOK.md`), browser support matrix (`docs/BROWSER_SUPPORT_MATRIX.md`), performance budgets (`docs/PERFORMANCE_BUDGETS.json`), third-party notices (`THIRD_PARTY_NOTICES.md`), and MVP release checklist (`docs/RELEASE_CHECKLIST.md`).

### Known Issues (2026-12-11 Production-Build Audits)
- Live PDF preview/export uses an interim local ASCII PDF generator rather than the BusyTeX WASM worker (`RF-197`–`RF-199`).
- Service Worker registration, full app-shell/compiler precaching, install icons, and the update banner are not wired into the live app yet (`RF-203`–`RF-205`).
- Single-resume backup UI (`RF-206`), version-history UI (`RF-207`), and automatic editor autosave (`RF-192`–`RF-193`) are not yet wired into the UI.

### Verified Baseline
- Accepted MVP pre-tag `main` commit: `ed4d1e0` (PR #65, `RF-001`–`RF-154` & `RF-160` complete).
