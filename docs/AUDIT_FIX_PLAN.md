# Post-audit fix plan (RF-187 – RF-260)

Source: three audits on 2026-12-11 of `main` at `0a7516c`, run against a local production build. Findings F1–F5 and U1–U13 are listed in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md). This file says how each task should be done. It is a plan, not evidence: nothing here is implemented, and each task still needs its own `docs/evidence/RF-NNN.md` when started.

## How to use this plan

- Tasks stay strictly sequential, as `AGENTS.md` requires. File paths below are where the change is expected; confirm them when the task starts.
- Every task adds a regression test that fails on current `main` first. Existing suites passed while these defects shipped, so a green suite is not proof.
- Unit tests go next to the code. Browser behaviour goes in a new `e2e/rfNNN-*.spec.ts`.
- Owner decisions needed: RF-197 (application licence, ADR-0004), RF-200 (Sinhala and other scripts stay unsupported under pdfLaTeX per ADR-0002, or XeTeX is reopened), RF-222 (whether a download-only mode ships).

## Order and why

1. **Phase 14 first.** It stops the app telling users things that are false, and it is small.
2. **Phase 15 before 16.** Data loss hurts today; the compiler is large and risky.
3. **Phase 16 before 17.** Offline caching has to cache the real compiler assets.
4. **Phases 18, 19 and 20 last.** They change layouts that phases 15–17 touch, so doing them earlier means rework.

Phase 19 is human-centred and can be pulled forward task by task if the owner prefers, but dependencies in `TASKS.json` would need an approved update.

---

## Phase 14 · Truthful status and silent-corruption guard

**RF-187 Report real offline and compiler status**
- Files: `src/components/offline/offlineReadinessModel.ts`, `OfflineReadinessIndicator`, `src/app/routes.tsx` (Dashboard and Settings snapshots), `src/modules/offline/*`.
- Approach: the snapshot is currently supplied as a constant with `offlineReady: true`. Build it from `navigator.serviceWorker.controller`, a Cache Storage check for the precache name, and the compiler asset manifest. Until RF-203 lands, the honest state is "Not available offline yet".
- Tests: unit tests for ready, not ready, offline-and-not-ready; e2e asserts the text is absent on a fresh load.
- Risk: users see a worse status than before. That is correct; note it in the changelog.

**RF-188 Block silent character loss in PDF export**
- Files: `src/components/preview/localPreviewCompiler.ts`, the preview pane and export button.
- Approach: before generating, scan resume text for characters the generator cannot encode, list them (for example `é`, `€`, Sinhala), and disable export with a message naming them. Remove the guard when RF-199 replaces the generator.
- Tests: `José`, `€20k` and Sinhala names block export with the characters listed; plain ASCII exports unchanged.
- Risk: blocks many names. Accept this for now; silent corruption is worse.

**RF-189 Remove developer scaffolding from Dashboard**
- Files: `src/app/routes.tsx` (Dashboard section).
- Approach: delete the LaTeX proof-of-concept fixture block, the "New resume dialog" button that saves nothing and the capabilities card. Keep Create, Import, Templates and Settings reachable from the resume list header.
- Tests: update `e2e/qa-dashboard-import.spec.ts` and `e2e/live-workspace.spec.ts` for removed elements.

**RF-190 Correct capability claims in documentation**
- Files: `README.md`, `docs/USER_GUIDE.md`, `CHANGELOG.md`, `docs/RELEASE_CHECKLIST.md`.
- Approach: list each claim (WASM compilation, offline use, install, update banner, single-resume backup, compiler logs), try it in the built app, then fix or move it to a Known issues section. README still says pre-MVP starter.
- Tests: none beyond `npm run check`; the task record lists each claim with the observed result.

## Phase 15 · Protect user data

**RF-191 Keep unsaved input when another panel saves**
- Files: `src/app/routes.tsx` lines around 1143, 1168 and 1177, where forms are keyed `${document.id}:${document.revision}`.
- Approach: any save bumps the revision, which remounts every form and discards what was typed. Key forms by resume ID only, and have each form re-sync from props only when its own fields are not dirty.
- Tests: type in Contact, toggle a section, change template; value stays. Also check conflict resolution still reloads correctly.
- Risk: stale form state after a conflict reload. Cover with the multi-tab test from RF-184.

**RF-192 Autosave structured editor changes**
- Files: `src/components/editor/editorAutosaveBridge.ts`, `EditorAutosaveBar.tsx`, every section form, `routes.tsx`.
- Approach: the autosave service exists but section forms only save on their button. Send each change to the service with a debounce, flush on section switch, route change and `visibilitychange`, and keep the explicit Save buttons as "Save now" until RF-219 decides their fate. Wire the unload guard to the service's dirty state.
- Tests: type, switch section, reload without pressing Save; values persist. Failure path: quota error keeps content in memory and shows the existing banner.
- Risk: write amplification and revision churn. Debounce about 800 ms and coalesce revisions.

**RF-193 Preserve custom LaTeX drafts**
- Files: source workspace, `sourceOverrideRepository`, `draftRepository`.
- Approach: write unsaved custom-source edits to the draft store on a debounce; on load offer "Restore unsaved edits" or "Discard".
- Tests: edit custom source, reload, restore; discard removes the draft; generated mode never overwrites it.

**RF-194 Keep the open resume through the Editor nav link**
- Files: `src/app/AppLayout.tsx`, router in `routes.tsx`.
- Approach: remember the last opened resume ID (session storage plus the repository's most recently updated record as fallback). With none, show a picker.
- Tests: open, visit Settings, click Editor, same resume opens; with zero resumes the picker or create prompt shows.

**RF-195 Keep unmatched lines in import review**
- Files: `src/components/import/ImportReviewScreen.tsx`, `commitReviewedImport.ts`, `src/modules/parser/experienceExtractor.ts` and `educationExtractor.ts`.
- Approach: show each block's source lines beside editable fields. Unassigned lines go into a visible "needs a home" list that must be assigned or discarded before commit. Role and company currently stay empty when there are no `Company:` labels, and the source line is lost.
- Tests: accept everything on `Senior Engineer, Acme Ltd`; "Acme" is present in the saved resume or still listed as unresolved.
- Risk: more clicks. Mitigate with RF-196 suggestions.

**RF-196 Suggest unlabeled import fields for confirmation**
- Files: `nameExtractor.ts`, `experienceExtractor.ts`, `educationExtractor.ts`, `projectsExtractor.ts`, `extrasExtractor.ts`.
- Approach: deterministic patterns only ("Title, Company", "Title | Company | dates", "Degree, University, years"), always marked ambiguous, never applied by "Accept unambiguous".
- Tests: a fixture set of common layouts; precision matters more than recall. No invented facts.

## Phase 16 · Ship the approved BusyTeX compiler

**RF-197 Complete licensing obligations**
- Files: `LICENSE`, `NOTICE`, `docs/THIRD_PARTY.md`, ADR-0004 follow-up.
- Approach: owner picks an AGPL-3.0-compatible licence; add the Corresponding Source offer and notices required by ADR-0004. No compiler binary ships before this is accepted.
- Gate: owner approval recorded in the task record.

**RF-198 Publish pinned BusyTeX assets with the site**
- Files: `experiments/compiler/busytex/manifest.json`, `.github/workflows/*`, build script, `public/_headers`.
- Approach: download the pinned assets during CI, verify SHA-256 against the manifest, copy to `dist/compiler/`. Never commit binaries. Size budget is 76.6 MiB gzip per ADR-0002.
- Tests: CI fails on a hash mismatch; deployed assets resolve under `/ResumeForge/compiler/`; CSP unchanged.
- Risk: GitHub Pages size and bandwidth limits. Check before merging.

**RF-199 Compile preview and export with the BusyTeX worker**
- Files: `src/modules/compiler/busytexAdapter.ts`, worker lifecycle and job coordinator, `src/components/preview/*`, remove `localPreviewCompiler.ts`.
- Approach: the adapter, worker and coordinator exist but the preview calls the hand-written generator. Wire the adapter in, show asset download progress, keep cancel and timeout, surface compiler diagnostics.
- Tests: PDF text matches the active `.tex`; links are clickable; long lines wrap; a custom macro and a table render; a LaTeX error shows its log line.
- Risk: first load downloads about 77 MB. Needs a clear progress and "keep offline" explanation.

**RF-200 Handle characters pdfLaTeX cannot typeset**
- Files: `src/modules/templates` escaping, `script-scope` check from the compiler experiment.
- Approach: map supported symbols (`≥`, `→`, `€`) to LaTeX commands, and warn before compile on unsupported scripts as ADR-0002 requires. Never drop text silently. The `.tex` export applies the same mapping.
- Tests: a `.tex` containing `≥` and `€` compiles with pdfLaTeX in CI; Sinhala triggers a named warning.
- Decision needed from the owner: stay unsupported or reopen XeTeX.

**RF-201 Verify formatting settings change real output**
- Files: `src/modules/templates/layoutPreamble.ts`, `FormattingSettingsForm.tsx`.
- Approach: for each template, font, spacing, size and margin, compile and assert a measurable change (page count or extracted line positions). Fix 10.5 pt rounding to 11 pt. Make Classic and Academic visibly distinct, or merge them.
- Tests: golden-text per template and setting.

**RF-202 Revalidate ATS checks on compiled PDFs**
- Files: `src/modules/validation/*`, `AtsValidationPanel.tsx`.
- Approach: rerun rules on real compiler output; make corrective actions name the actual cause (for example a missing glyph) instead of blaming user LaTeX.
- Tests: ATS fixtures from compiled PDFs; an unsupported glyph reports a specific message.

## Phase 17 · Working offline PWA

**RF-203 Register the service worker under the base path**
- Files: `src/modules/offline/serviceWorkerRegistration.ts`, `src/main.tsx`, `public/sw.js`.
- Approach: the registration module exists but is never called, and the script path is root-relative, which is wrong under `/ResumeForge/`. Call it at startup with `import.meta.env.BASE_URL`.
- Tests: production build served from a subpath has one registration.

**RF-204 Precache app shell and compiler assets**
- Files: `public/sw.js`, build plugin to emit the precache list.
- Approach: the worker precaches no JavaScript or CSS. Generate the list from hashed build output plus the compiler manifest, with progress, quota handling and real readiness state feeding RF-187.
- Tests: the existing offline specs never reload while offline. Add one that goes offline, reloads, edits, compiles and exports.

**RF-205 Prompt for safe updates and add install icons**
- Files: update flow module, banner component, `public/manifest.webmanifest`, icon assets.
- Approach: versioned caches, an update banner that waits for the user, PNG and Apple touch icons.
- Tests: new build installs without interrupting an edit; install prompt appears in Chrome and Edge.

## Phase 18 · Missing UI, usability, accessibility and performance

**RF-206 Rename and single-resume backup.** Files: `resumeRepository.ts`, `singleResumeExport.ts`, editor header, `ResumeList.tsx`. Expose both; rename is a title update with validation shared with RF-218. Test round trip: export one, restore into an empty profile.

**RF-207 Version history with restore.** Files: `versionRepository.ts`, new history panel. Snapshot list, comparison, restore as a new revision so nothing is lost. Test restore keeps current content recoverable.

**RF-208 Resumes first on Dashboard.** Files: `routes.tsx`, `ResumeList.tsx`. List at top with search, sort, local time, first-run empty state with three choices (blank, import, sample).

**RF-209 Editor tabs and sticky preview.** Files: `EditorLayout.tsx`, `editorSections.ts`, `SplitPane`. Content, Design and Preview tabs; auto-refresh preview after RF-199; collapsible LaTeX and ATS panels. Page height target under 1,500 px on desktop.

**RF-210 Plain language and recoverable deletes.** Remove "Active resume workspace: <uuid>", "Revision N", "canonical local schema" and UTC stamps from the UI; add undo for deleted entries.

**RF-211 Import as its own step; true template previews.** Move import out from under "Create blank resume"; generate thumbnails from compiled output after RF-199.

**RF-212 Editor accessibility violations.** Visibility buttons: accessible name must contain the visible label; fix dark-theme CodeMirror token contrast. Test with axe on every route in both themes.

**RF-213 Lazy-load heavy modules.** Code-split PDF.js, CodeMirror and secondary routes. Target main bundle under 550 KB (baseline 1.1 MB); update `docs/PERFORMANCE_BUDGETS.json`; offline specs must still pass.

**RF-214 Sign off post-audit fixes.** Regression suites for offline reload, type-navigate-verify, import-then-inspect and PDF text equality; refresh README screenshots, guide, changelog and release checklist, then run the checklist against the deployed site.

## Phase 19 · Human-centred usability and worst-case recovery

**RF-215 Guide people with PDF or Word resumes (U1)**
- Files: `src/components/import/txtFileReader.ts` (message at "Unsupported file"), `TxtFileUpload.tsx`, `RawResumeInput.tsx`.
- Approach: reason plus next step in the error ("Open it, select all, copy, paste below"), a short how-to next to the control, and a drop target on the paste area.
- Tests: `.pdf` and `.docx` show the steps; dropping a `.txt` fills the box; dropping other types shows the same guidance.
- Later feature, not in scope: real PDF or DOCX parsing.

**RF-216 Normalize pasted Word and PDF text (U2)**
- Files: `src/modules/parser/normalize.ts`, `experienceExtractor.ts` (`BULLET_LINE_PATTERN` accepts only `- * • ◦ ▪ ‣`), `nameExtractor.ts`, `contactExtractor.ts`.
- Approach: add `● ○ ■ □ ➢ ✓ –` to bullets; split tab-separated and pipe-separated contact lines; replace non-breaking spaces and collapse runs of spaces and tabs; treat a short all-caps first line before any heading as the name candidate (ambiguous, for review).
- Tests: fixtures made from real Word and PDF copy patterns (synthetic content); original text stays verbatim in the review pane.

**RF-217 Warn before empty create or export (U3)**
- Files: `commitReviewedImport.ts`, import review screen, `pdfDownload.ts`, `sourceDownload.ts`, preview pane.
- Approach: confirm when nothing is accepted; on export, compile or `.tex`, warn if the name is empty or every section is empty, with a "Export anyway" path.
- Tests: gibberish import asks first; empty resume export asks first.

**RF-218 Field-level validation (U4)**
- Files: `src/modules/core/contact.ts`, `contactFormModel.ts`, `CreateResumeForm.tsx`, `resumeRepository.ts` (the generic "Resume document failed validation before storage" message).
- Approach: map validation issues to fields and show them inline with limit and example; focus the first error; counters near limits; phone accepts digits, spaces and `+ - ( )` with a hint, not strict rules; name required before save.
- Tests: empty name, bad email, over-long name and title each show a specific inline message and never "Saved".

**RF-219 Clear stale status messages (U5)**
- Files: `routes.tsx` (`setStatusMessage`, for example "Saved contact (revision N)"), `EditorAutosaveBar.tsx`.
- Approach: one status line owned by the autosave service; panel messages scoped to their panel and cleared on the next edit. Decide the fate of per-section Save buttons together with RF-192.
- Tests: failed Summary save after a successful Contact save never shows the Contact message.

**RF-220 Distinguishable resumes and recoverable deletes (U6)**
- Files: `ResumeList.tsx`, `DeleteResumeDialog.tsx`, `createResumeAction.ts`, `resumeRepository.ts`.
- Approach: default titles "Untitled Resume", "Untitled Resume 2"; card shows template, first line of summary or name, local date. Deleting soft-deletes for a short window with an Undo toast, then purges.
- Tests: three blank creates have unique titles; undo restores versions and drafts too.
- Risk: soft delete must not break "Delete all local data" or backups.

**RF-221 Missing or deleted resume (U7)**
- Files: `src/components/editor/ManualEntryStarter.tsx` (shows "Start blank resume manually" for an unknown ID), `routes.tsx`, conflict dialog.
- Approach: unknown ID shows "This resume doesn't exist or was deleted" with Back to dashboard as the primary action. If a save fails with "Resume record was not found", keep the typed content and offer "Save as a new resume".
- Tests: open a deleted ID; delete in tab B then save in tab A.

**RF-222 Blocked storage (U8)**
- Files: `src/modules/storage/migrations.ts` ("Could not open or migrate local IndexedDB storage"), Dashboard and Create states.
- Approach: plain explanation (private window, storage blocked, browser setting), steps for Chrome, Edge, Firefox and Safari, disable create actions, hide offline claims. Optional download-only mode needs owner approval.
- Tests: use an init script that removes `indexedDB`; screens show the message and no technical terms.

**RF-223 Data-safety nudges (U9)**
- Files: `src/modules/storage/quotaRecovery.ts`, `StorageSettingsPanel.tsx`, Dashboard.
- Approach: call `navigator.storage.persist()` after the first successful save with a one-line explanation; store `lastBackupAt` in preferences; show it on Dashboard and Settings; one dismissible reminder after 30 days.
- Tests: reminder appears only when never backed up or stale; dismissal persists.
- Privacy: nothing leaves the browser.

**RF-224 Mobile ergonomics (U10)**
- Files: `EditorLayout.tsx`, `editorSections.ts`, shared Button and Field primitives, CSS tokens.
- Approach: minimum 44 px targets on touch, 16 px input text, wrap section tabs or add a visible scroll cue, sticky Preview shortcut, collapse formatting and ordering panels by default.
- Tests: Playwright iPhone profile asserts no control under 44 px and no input under 16 px.

**RF-225 Focus and announcements (U11)**
- Files: `src/app/AppLayout.tsx`, route components, autosave bar.
- Approach: on route change focus the page `h1` (tabindex -1); a polite live region for save results and errors; keep visible focus rings.
- Tests: after navigation `document.activeElement` is the heading; screen-reader text appears on save.

**RF-226 Safe export file names (U12)**
- Files: `src/modules/export/sourceDownload.ts` (`sanitizeDownloadBaseName`), `pdfDownload.ts`.
- Approach: the full Unicode name from a title with accents, quotes and emoji reached the status line but the browser saved `download`. Use an ASCII-safe stem (`name-resume-YYYY-MM-DD`) with a fallback when the title is empty after sanitizing; keep the readable title in metadata only.
- Tests: accent, quote, slash, Sinhala and emoji titles in Chromium, Firefox and WebKit if available.

**RF-227 Guide the first resume (U13)**
- Files: `EditorLayout.tsx`, new checklist component, Dashboard empty state.
- Approach: short checklist (contact, experience, education, preview, export) with progress from real data; optional synthetic sample resume.
- Tests: checklist updates as sections fill; sample resume never mixes with user data.

**RF-228 Sign off human worst-case scenarios**
- Approach: turn every audit script into a Playwright spec: Word paste, wrong file types, empty export, blocked storage, quota full, deleted in another tab, 390 px touch targets, keyboard-only flow, odd file names. Add them to `docs/RELEASE_CHECKLIST.md` for manual repetition.

---

## Phase 20 · Overlooked flows

Found in the third audit. Findings V1–V13 are in the roadmap.

**RF-229 Set page titles and announce route changes**
- Files: `src/app/AppLayout.tsx`, route components in `routes.tsx`. Observed: every route, including the editor, keeps the title `ResumeForge`, and the editor h1 is a generic `Resume editor`. Approach: a small `usePageTitle` hook called by each route; title updates when the resume is renamed (RF-206). Tests: unit test per route; e2e asserts titles after navigation and after rename. Pairs with RF-225 focus work.

**RF-230 Validate empty and incomplete entries in every section**
- Files: `EducationEditor.tsx`, `ExperienceDetailForm.tsx`, `ProjectsEditor.tsx`, `CertificationsEditor.tsx`, their `*Model.ts` files, `src/modules/core/*`. Observed: Save education with no institution answered `Saved education (revision 2)`. Approach: shared entry-validation helper next to RF-218 field messages; empty untouched entries are discarded on save with a note instead of stored. Tests: one per section.

**RF-231 Guard in-app navigation while changes are unsaved**
- Files: `editorAutosaveBridge.ts`, `AppLayout.tsx`, router. Observed: typing in Summary then clicking Dashboard gave no prompt and the text was gone on return. Approach: the autosave dirty flag from RF-192 blocks hash navigation (confirm dialog, Save and leave, Leave, Stay). Browser tab close already uses the unload guard. Tests: link click, Back button, route change while a save is pending.

**RF-232 Make the Templates page say which resume it changes**
- Files: `src/components/templates/*`, `routes.tsx` Templates route. Observed: with three resumes, Use Academic silently applied to the most recently created one (`Gamma CV`) with no picker. Approach: a select defaulting to the last opened resume, plus a preview of that resume in the chosen template after RF-199. Tests: apply to a non-default resume; with no resumes the page offers Create.

**RF-233 Handle PDF viewer load failure offline**
- Files: `src/components/preview/*`, lazy imports of PDF.js, `public/sw.js`. Observed: going offline mid-session and pressing Compile PDF showed `Unable to render PDF document: Failed to fetch dyn...` while the page still said Offline ready. Approach: precache the chunk in RF-204 and wrap the lazy import in an error boundary with a friendly retry. Tests: set offline in Playwright before first Compile and after.

**RF-234 Stop ATS checks passing near-empty resumes**
- Files: `src/modules/validation/*`, `AtsValidationPanel.tsx`, `deterministicSuggestions.ts`. Observed: a resume with a name and email (16 extracted characters) showed Pass 6, Warn 0, Fail 0. Approach: minimum thresholds (sections present, characters, one entry) produce a Not assessed state with next steps; keep the non-guarantee wording. Tests: empty, minimal and normal fixtures.

**RF-235 Make custom LaTeX mode explicit in the structured forms**
- Files: `EditorSourceWorkspace`, `SourceDivergenceGuard`, `EditorLayout.tsx`. Observed: in custom mode a changed name was not in the exported `.tex`; the only notice sits in the source area, far from the form. Approach: sticky banner above the forms plus an indicator in the preview header; do not disable fields. Tests: banner appears and disappears with mode; edit keeps stored data intact.

**RF-236 Rewrite restore and backup wording in plain language**
- Files: `RestorePreviewDialog.tsx`, `src/modules/backup/*`, `StorageSettingsPanel.tsx`. Observed: errors read `Malformed backup JSON: Unexpected token o...` and `Unsupported backup format. Expected "resumeforge-backup"`; the preview shows `Scope: full-backup` and `Exported: 2026-12-11T23:01:30.783Z`; focus stays on the page body. Approach: map error codes to messages, format dates locally, add an Export first option for Replace all. Tests: malformed, wrong format, oversized and valid files in every mode.

**RF-237 Unify terminology and name duplicates clearly**
- Files: `routes.tsx`, `ResumeList.tsx`, `createResumeAction.ts`, editor header. Observed: Dashboard `New resume`, nav `Create` and page `Create blank resume` name one action; editor `Export latest draft (JSON)` versus Settings `Export full backup`; Duplicate produced two identical titles. Approach: a short glossary in the task record, then rename and add a `Copy of` prefix with a number on repeats. Tests: label snapshot test across routes.

**RF-238 Make the mobile PDF preview readable**
- Files: `PreviewCompilePane`, `PdfViewer`. Observed: after Compile on an iPhone profile the page rendered about 266 px wide, too small to read. Approach: Full screen preview button with larger default scale and touch zoom; keep the page count and export controls. Tests: iPhone profile asserts canvas width and the full-screen toggle.

**RF-239 Sign off third-audit scenarios**
- Approach: convert the audit scripts into Playwright specs named `rf239-*.spec.ts`; add manual steps to the release checklist; update the audit findings table with results. No new behaviour.

---

## Phase 21 · Visual density, header hierarchy, and workspace space utilization

Source: live browser visual UI/UX audit on 2026-12-16 across `1440×900` (Light & Dark) and `390×844` (Mobile) on the production build (`478f68c`).

**RF-240 Redesign header navigation bar and shell spacing (L1, L2)**
- Files: `src/app/AppLayout.tsx`, `src/app/styles.css`.
- Observed: `Theme: System` sits awkwardly in the center of the header because `justify-between` spaces 3 children (`Brand`, `Theme + Menu`, `Nav`); on 390 px mobile the header wraps onto 2 rows (~100 px); programmatic `.focus()` on `h1[tabindex="-1"]` draws a full-width focus rectangle on route arrival.
- Approach: restructure the header into Brand + Primary Nav on the left/center-left and subtle `Local-only` badge + compact Theme switcher (+ mobile Menu) on the far right; keep mobile header single-row (`<= 60 px`); tighten `<main>` vertical padding (`py-5`); suppress full-width focus box on programmatic `h1[tabindex="-1"]` while preserving `:focus-visible` on all interactive controls.
- Tests: Playwright layout assertions for header alignment, right-edge theme toggle, and single-row mobile header.

**RF-241 Compact editor chrome and first-resume checklist (L3, L4)**
- Files: `src/app/pages/EditorPage.tsx`, `src/components/editor/EditorAutosaveBar.tsx`, `src/components/editor/FirstResumeChecklist.tsx`, `src/components/editor/EditorLayout.tsx`.
- Observed: ~430 px of stacked chrome on desktop (48% of 900 px) and ~660 px on mobile (78% of 844 px, zero form inputs visible above the fold); duplicate `Export backup` and `Export latest draft (JSON)` buttons stacked 16 px apart; `Email` input clips in the narrow 2-column grid at 1440 px; mobile sticky `Preview PDF` overlaps the `Experience` section tab.
- Approach: merge editor title, Rename, compact save-status/timestamp, and Export backup into one ~48 px toolbar (keeping JSON draft rescue for error/conflict states); slim `FirstResumeChecklist` to a single horizontal bar (collapsed by default on narrow phones); adjust section nav to `10.5rem` and split ratio to `1.05fr / 0.95fr`; add bottom clearance for mobile sticky `Preview PDF`.
- Tests: Playwright bounding-box assertions verifying desktop/mobile above-the-fold form visibility, zero overlap, and intact autosave/conflict/checklist flows.

**RF-242 Streamline PDF preview pane controls and remove technical clutter (L5)**
- Files: `src/components/templates/InlineTemplateSelector.tsx`, `src/components/preview/EditorPreviewWorkspace.tsx`, `src/components/preview/PreviewCompilePane.tsx`, `src/components/preview/PdfViewerControls.tsx`.
- Observed: ~240 px of stacked preview chrome (`Template v1.0.0 · pdflatex` card + 2-line description, separate auto-refresh row, compile row, zoom row with misleading `Fit width [0]` keycap) leaves only ~150 px of PDF visible at 1440×900.
- Approach: replace the tall inline template card with a compact single-row template bar without `v1.0.0 · pdflatex` or verbose descriptions; fold auto-refresh into the preview toolbar; remove the `[0]` badge inside `Fit width`; keep all compile/export/zoom/full-screen controls reachable.
- Tests: Playwright assertions verifying compiled PDF visibility above the fold and all compile/zoom/template-switch E2E specs pass.

**RF-243 Optimize space utilization on Dashboard, Create, Import, Templates, and Settings (L6, L7)**
- Files: `src/app/routes.tsx`, `src/components/dashboard/ResumeList.tsx`, `src/app/pages/ImportPage.tsx`, `src/app/pages/TemplatesPage.tsx`, `src/components/templates/TemplateGallery.tsx`, `src/app/pages/SettingsPage.tsx`, `src/components/storage/SettingsWorkspace.tsx`.
- Observed: `max-w-5xl` wastes ~400 px on 1440 px screens while stretching Create's 2-field form across 1024 px; Dashboard has a 130 px redundant hero, 4 duplicate nav buttons, and 2 stacked status cards (~180 px); Templates repeats `Target: <title>` beside the `<select>` and shows `v1.0.0 · pdflatex`; Import Review keeps the `Paste existing plain text` subheader visible; Settings stacks 2 full-width status cards above Backup & Restore.
- Approach: promote `Your resumes` to the Dashboard `<h1>` with compact `Create resume` + `Import resume` CTAs and a single slim status strip; widen Dashboard (`lg:grid-cols-3`), Templates (`xl:grid-cols-4`, removing redundant `Target:` and `v1.0.0 · pdflatex`), Import Review, and Settings to `max-w-7xl`; narrow Create to `max-w-xl`; hide paste subheader during Import Review; merge Settings top status cards into one row.
- Tests: Playwright E2E assertions across Dashboard, Create, Import, Templates, and Settings.

**RF-244 Visually verify redesigned UI across desktop and mobile (L8)**
- Files: `e2e/rf244-ui-density-and-layout.spec.ts`, `docs/RELEASE_CHECKLIST.md`.
- Approach: add automated Playwright layout/density sign-off spec covering header alignment, above-the-fold editor inputs and PDF canvas, non-overlapping mobile controls, and responsive grid utilization; re-run full `npm run check` and `npm run test:e2e`; add Section 10 to `docs/RELEASE_CHECKLIST.md`.

---

## Phase 22 · Re-audit fixes

Source: full re-audit on 2026-12-16 and 2026-12-17 of `223f816` (production build, Chromium). The live pages, screen readers, real phones, Safari and Firefox were not tested.

**RF-245 Keep valid edits when a field is invalid**
- Files: `EditorPage.tsx`, the structured section forms, the autosave service and navigation guard.
- Observed: An invalid email, date or link discards every other edit in that form on section switch, navigation, reload or "Update now". With a bad year the header still says "Changes saved locally".
- Approach: Save valid fields, or mark the form dirty so status and navigation guard cover it (F01).
- Tests: Section switch, navigation, reload and update prompt never drop edits silently; e2e covers each.

**RF-246 Confirm and preserve custom LaTeX before regenerating**
- Files: `EditorSourceWorkspace.tsx`, `versionRepository.ts`.
- Observed: "Return to generated mode" deletes hand-edited LaTeX with no confirmation, and version history does not hold it.
- Approach: Confirmation dialog and a restorable copy of the custom source in version history (F02).
- Tests: Cancel keeps the source; after confirming, the source can be restored.

**RF-247 Never print the resume title as the person's name**
- Files: The LaTeX and PDF generation path for the resume header.
- Observed: A blank full name makes the private resume title the printed name.
- Approach: Remove the title fallback from PDF and .tex output (F03).
- Tests: A blank name yields output without the title.

**RF-248 Fix phone overflow and the floating Preview button**
- Files: Dashboard resume cards, editor layout styles.
- Observed: A 200-character title makes the 360 px Dashboard about 2,030 px wide. The floating Preview PDF button covers form controls at 360 and 768 px.
- Approach: Wrap long titles; give the Preview button reserved space (F05, F06).
- Tests: No horizontal scroll at 360 and 768 px; no editor control is permanently covered, and each can be scrolled clear of the Preview bar.

**RF-249 Remove the false ATS reading-order failure**
- Files: `src/modules/validation/readingOrderRule.ts`.
- Observed: The built-in sample reports one reading-order failure because anchors match the first substring occurrence.
- Approach: Sequential anchor matching on whole lines (F07).
- Tests: The sample resume passes; a truly reordered PDF still fails.

**RF-250 Bring user documentation up to date**
- Files: `README.md`, `docs/USER_GUIDE.md`, `docs/THIRD_PARTY.md`, `docs/RELEASE_CHECKLIST.md`.
- Observed: Documents describe an interim PDF engine, inactive offline support and missing features that have shipped.
- Approach: Rewrite stale parts of README, USER_GUIDE and THIRD_PARTY (F08).
- Tests: Each capability statement matches observed behaviour.

**RF-251 Disclose the compiler download**
- Files: Service worker registration, offline status strip.
- Observed: About 125 MB downloads on first visit without saying so.
- Approach: State the size and let the user choose when to download (F04).
- Tests: No large download starts before it is disclosed.

**RF-252 Use plain language for errors and empty states**
- Files: Compile and character errors, empty and not-found preview states.
- Observed: ADR IDs, version strings and internal nouns are visible.
- Approach: Rewrite character and LaTeX errors and remove internal terms (F09, F14).
- Tests: No ADR IDs, version strings or internal nouns in the UI.

**RF-253 Improve import pairing and keep review state**
- Files: `src/components/import/`, the import parser suggestions.
- Observed: A tab-separated role line swaps company and role; leaving the review discards it silently.
- Approach: Better company and role assignment, swap control, unsaved guard (F10, F11).
- Tests: Tab-separated sample maps correctly; leaving warns.

**RF-254 Make restore, focus and undo consistent**
- Files: Backup restore, delete and remove actions.
- Observed: Overwrite restore keeps a newer source override; focus falls to the page body after deletes; delete Undo is lost on navigation.
- Approach: Overwrite handles overrides and drafts; manage focus; keep undo across routes (F12, F13).
- Tests: Restored resume matches the backup; focus never falls to body after delete.

**RF-255 Use multi-line bullet fields**
- Files: Experience, project and custom section forms.
- Observed: Bullets are single-line inputs and are cut off on phones.
- Approach: Auto-growing text areas for bullets and descriptions (F15).
- Tests: Full text is visible at 360 px.

**RF-256 Fix minor navigation and accessibility issues**
- Files: Templates page, not-found route, styles, lazy-load boundaries.
- Observed: Stale template target, loading chrome on not-found, invisible selection in forced colours, no focus on the invalid field, whole-page chunk failures.
- Approach: Template target, not-found state, forced colours, error focus, chunk errors (F16, F19 to F22).
- Tests: A test covers each item.

**RF-257 Close CI and branch protection gaps**
- Files: `.github/workflows/ci.yml`, branch settings (owner).
- Observed: `main` is unprotected, the Poppler test is skipped and browser tests only use the dev server.
- Approach: Install poppler-utils, smoke-test the production build, document branch protection for the owner (F18).
- Tests: CI installs poppler-utils and fails if the Poppler test is skipped, CI smoke-tests the production build, and the missing branch protection is documented for the owner to enable (an owner setting; not changed here).

**RF-258 Harden assets, PDF metadata, headers and budget**
- Files: Compiler asset loading, templates, performance budgets.
- Observed: A tampered compiler file still runs, PDFs lack Title and Author, header limits are undocumented and the JavaScript budget waiver is pending.
- Approach: Block unverified compiler assets, set PDF metadata, document header limits, put the JS budget waiver to the owner (F17, F23 to F25).
- Tests: A tampered compiler file blocks compile, PDFs carry Title and Author, GitHub Pages header limits are documented, and the pending JS budget waiver is put to the owner with a recommendation (the decision is the owner's).

**RF-259 Run the release gate on the deployed site**
- Files: `docs/RELEASE_CHECKLIST.md`.
- Observed: The RF-214 deployed-site checklist row is still PENDING.
- Approach: Complete the RF-214 checklist against the live URL and record owner decisions on waivers.
- Tests: No PENDING or REQUESTED row remains.

**RF-260 Stop saves racing into a false conflict**
- Files: `src/modules/storage/autosaveService.ts`, `EditorPage.tsx`.
- Observed: found while verifying RF-247. A Design-tab save and the debounced autosave can write from the same revision, raising "Resume changed in another tab" with one tab open. Reproduces on `223f816` (1 in 60 runs of the RF-191 test).
- Approach: Make direct saves and the autosave queue take turns on the resume revision.
- Tests: A draft autosave that comes due during a direct save waits and then succeeds; no conflict is raised.

---

## Not scheduled

Features suggested in the audit but still not planned: job-description keyword matching, PDF and DOCX import, DOCX export, cover letters, a live page-fit estimate, encrypted backups. Each needs an approved scope change and new task IDs.

Planned since 2026-12-19 in [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md) (Phase 23, RF-261 to RF-302): JSON Resume import (RF-282), more deterministic bullet suggestions (RF-283), plain-text export (RF-286), three new templates (RF-270 to RF-272), light resume variants (RF-279) and a document-language setting (RF-289).

## Known gaps in the audits

The live site was not tested; Firefox, Safari, real phones and screen readers were not tested; the Tauri prototype and a line-by-line security review were out of scope.
