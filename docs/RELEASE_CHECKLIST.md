# ResumeForge MVP Release Checklist

**Release Target:** MVP (`v0.1.0` candidate, Phase 0–9)
**Checklist Task:** `RF-154`
**Date:** `2026-12-10` (Post-audit note added `2026-12-12` in `RF-190`)
**Overall MVP Readiness Status:** **HISTORICAL MVP BASELINE — SUPERSEDED BY THE POST-AUDIT FIX PLAN (`RF-187`–`RF-239`).** Release tagging (`RF-155`) is done: the annotated tag `v0.1.0` exists on the remote.

> **Current status:** Sections below are dated records. Phase 22 (`RF-245`–`RF-260`) is complete and the `RF-259` deployed-site release gate passed against `https://ru5iru.github.io/ResumeForge/` (`0071242`) on `2026-12-18` with all owner waiver decisions recorded (see Section 11).

> **Post-Audit Status Update (`RF-190`):** Three production-build audits on `2026-12-11` found that while module-level tests passed, several capabilities were not yet wired into the live browser UI (BusyTeX WASM compilation, Service Worker registration/precaching, update banner, single-resume backup UI, and automatic editor autosave). See [docs/AUDIT_FIX_PLAN.md](AUDIT_FIX_PLAN.md) (`RF-187`–`RF-239`) for the active fix plan. Those sign-off tasks (`RF-214`, `RF-228`, `RF-239`) were completed before `v0.1.0` was tagged.

---

## 1. Roadmap Completion Status

- **Phase 0 · Foundations & Toolchain (`RF-001`–`RF-010`, `RF-160`):** `DONE`
- **Phase 1 · Compiler Gate & License Audit (`RF-011`–`RF-017`):** `DONE`
- **Phase 2 · Core Domain & Storage (`RF-018`–`RF-040`):** `DONE`
- **Phase 3 · Parser & Guided Import (`RF-041`–`RF-061`):** `DONE`
- **Phase 4 · Structured Editor Workspace (`RF-062`–`RF-083`):** `DONE`
- **Phase 5 · Templates & LaTeX Generation (`RF-084`–`RF-098`):** `DONE`
- **Phase 6 · Browser Compiler & Source Workspace (`RF-099`–`RF-115`):** `DONE`
- **Phase 7 · ATS Readability Validation (`RF-116`–`RF-129`):** `DONE`
- **Phase 8 · Backup, Privacy & PWA Offline (`RF-130`–`RF-144`):** `DONE`
- **Phase 9 · Release Hardening (`RF-145`–`RF-154`):** `DONE` (`RF-155` Tag release is done; tag `v0.1.0` exists)
- **Phase 10 · Optional Native Packaging (`RF-156`–`RF-159`):** Post-MVP optional (not blocking MVP release)
- **Phase 11 · Live Feature Wiring & Full-Feature QA (`RF-161`–`RF-170`):** `DONE`
- **Phase 12 · Exhaustive Interaction, Negative-Path, and Defect-Fix Verification (`RF-171`–`RF-185`):** `DONE` (theme switcher wired, `PdfViewer` canvas render-loop fixed & pixel-verified, `ContactForm`/`SummaryForm` conflict-reload staleness fixed, 38+ Chromium E2E tests green)

**Pending blocking MVP tasks:** **0**

---

## 2. Architecture, Licensing & Owner Sign-Off

| Gate / Artifact | Status | Evidence Reference |
| --- | --- | --- |
| Compiler licensing & BusyTeX owner sign-off | **APPROVED** | `docs/adr/0004-compiler-licensing.md`, `docs/adr/0002-compiler-selection.md`, `docs/evidence/RF-003.md`, `docs/evidence/RF-011.md` |
| Third-party notices & license inventory | **VERIFIED** | `THIRD_PARTY_NOTICES.md`, `tests/third-party-notices.test.mjs`, `docs/evidence/RF-146.md` |
| Dependency audit (`npm audit --audit-level=high`) | **0 HIGH/CRITICAL** | `docs/evidence/RF-146.md` |
| Privacy & CSP security audit | **VERIFIED** | `public/_headers`, `tests/privacy-audit.test.mjs`, `docs/evidence/RF-145.md` |

---

## 3. Quality, Verification & Hardening Evidence

| Verification Area | Status | Evidence Reference |
| --- | --- | --- |
| Full local check suite (`npm run check`) | **PASSING** | `docs/evidence/RF-154.md` (`check:plan`, `format:check`, `lint`, `test`, `test:unit`, `build`) |
| Accessibility audit (keyboard, focus, landmarks, labels) | **PASSING** | `src/components/ui/accessibilityAudit.test.tsx`, `docs/evidence/RF-147.md` |
| Performance & bundle budgets | **PASSING** | `docs/PERFORMANCE_BUDGETS.json`, `tests/performance-budgets.test.mjs`, `docs/evidence/RF-148.md` |
| Browser support matrix (Chrome/Edge PWA + Firefox browser mode) | **VERIFIED** | `docs/BROWSER_SUPPORT_MATRIX.md`, `tests/browser-matrix.test.mjs`, `docs/evidence/RF-149.md` |
| Storage resilience (eviction, quota, multi-tab, migration) | **PASSING** | `src/modules/storage/storageResilience.test.ts`, `docs/evidence/RF-150.md` |
| PDF interoperability across all 4 templates | **VERIFIED** | `src/modules/validation/pdfInteroperability.test.ts`, `tests/pdf-interop-poppler.test.mjs`, `docs/evidence/RF-151.md` |
| End-user documentation (no developer tools required) | **COMPLETE** | `docs/USER_GUIDE.md`, `tests/user-guide.test.mjs`, `docs/evidence/RF-152.md` |
| Static HTTPS deployment & rollback runbook | **TESTED** | `docs/DEPLOYMENT_RUNBOOK.md`, `tests/deployment-runbook.test.mjs`, `docs/evidence/RF-153.md` |
| Per-task engineering records (`RF-001`–`RF-154`, `RF-160`) | **COMPLETE** | `docs/evidence/RF-001.md` through `docs/evidence/RF-154.md` & `docs/evidence/RF-160.md` |

---

## 4. Explicit Limitations & Release Notes

- Native Poppler `pdftotext` checks (`tests/pdf-interop-poppler.test.mjs`) run automatically on Linux/CI hosts with `poppler-utils` installed and skip cleanly on Windows developer machines where `pdftotext` is absent; all four templates are verified locally via real `pdfjs-dist` extraction and an independent raw PDF 1.4 structural/stream parser.
- Local JSON backups are unencrypted plaintext and documented accordingly in `docs/USER_GUIDE.md`.
- ATS validation checks technical PDF readability only and makes zero ATS ranking or hiring guarantees.

---

## 5. Final Sign-Off Gate

- [x] Zero pending blocking MVP tasks (`RF-001`–`RF-154` and `RF-160` complete).
- [x] License owner sign-off recorded in `docs/adr/0004-compiler-licensing.md` and `THIRD_PARTY_NOTICES.md`.
- [x] Local verification (`npm run check` + task-record validator) green on release candidate branch.
- [x] PR merged with green GitHub Actions CI on `main` (required before `RF-155 — Tag release`); tag `v0.1.0` was then created (`RF-155`).

---

## 6. Phase 11 Live Wiring & Full-Feature QA Sign-Off (`RF-161`–`RF-170`)

- [x] `RF-161`–`RF-165`: LaTeX source editor + `.tex` export, local PDF compile/preview/export, live `AtsValidationPanel`, `SettingsWorkspace` backup/restore/storage/offline controls, and live `DashboardPage` wired and verified.
- [x] `RF-166` (`e2e/qa-dashboard-import.spec.ts`): Dashboard CRUD, UTF-8 `.txt` upload with BOM, parser review, and negative paths verified in Chromium.
- [x] `RF-167` (`e2e/qa-editor-templates.spec.ts`): Structured sections, unsafe link sanitization, formatting bounds, section visibility/ordering, reload persistence, and all 4 templates verified in Chromium.
- [x] `RF-168` (`e2e/qa-source-pdf-export.spec.ts`): Real `.tex` & `%PDF-` downloads, divergence guard resolution, zoom controls, and stale-export block verified in Chromium.
- [x] `RF-169` (`e2e/qa-ats-backup-conflict.spec.ts`): ATS extracted-text inspector, full backup round-trip, hostile backup rejection, guarded `DELETE ALL`, and multi-tab conflict resolution verified in Chromium.
- [x] `RF-170` (`e2e/qa-offline-themes-responsive.spec.ts`): Light/dark theme + desktop/mobile zero-overflow sweep and full offline edit/compile/export verified in Chromium.

---

## 7. Post-Audit Sign-Off (`RF-214`, 2026-12-14)

Covers `RF-187`–`RF-213`. (Historical: tagging waited for `RF-228` and `RF-239`, both now done.)

| Check | Status | Evidence |
| --- | --- | --- |
| `npm run check` | **PASSING** | `docs/evidence/RF-214.md` |
| `npm run test:e2e` (Chromium, local production-like run) | **PASSING** | `docs/evidence/RF-214.md` |
| Offline reload of the editor and every lazy page | **PASSING** | `e2e/rf204-offline-precache.spec.ts`, `e2e/rf213-lazy-loading.spec.ts`, `e2e/rf214-post-audit-regression.spec.ts` |
| Type, navigate away, come back | **PASSING** | `e2e/rf214-post-audit-regression.spec.ts`, `e2e/rf192-autosave-structured-editor.spec.ts` |
| Import, inspect review, open in editor | **PASSING** | `e2e/rf214-post-audit-regression.spec.ts`, `e2e/rf175-parser-import-review.spec.ts` |
| Exported PDF text equals what the ATS panel reads | **PASSING** | `e2e/rf214-post-audit-regression.spec.ts` (poppler `pdftotext` vs the in-app extraction) |
| Zero axe violations, light and dark | **PASSING** | `e2e/rf212-axe-accessibility.spec.ts` |
| Entry script under budget | **PASSING** | `tests/performance-budgets.test.mjs` (539 KB, budget 550 KB) |
| User guide and changelog current | **DONE** | `docs/USER_GUIDE.md`, `CHANGELOG.md` |
| Checklist run against the deployed site | **PASSING (2026-12-18, RF-259)** | Verified against live GitHub Pages deployment at https://ru5iru.github.io/ResumeForge/ (`main` @ `0071242`) in Chromium: SW registration, persistence, import, real BusyTeX WASM compile/export, ATS extraction, 0 axe violations (light & dark), offline reload, mobile 390 px layout, and 0 external requests. See Section 11 and `docs/evidence/RF-259.md`. |
| README screenshots | **NOT APPLICABLE** | The README has no screenshots; template previews are generated by `tools/generate-template-previews.mjs`. |
| Manual screen-reader pass | **PASS (2026-12-20, RF-300)** | Owner confirmed manual device/AT pass + live-site `axe-core` 0-violation scan across all 5 routes; see `docs/BROWSER_SUPPORT_MATRIX.md` and `docs/evidence/RF-300.md`. |
| Owner approval of the dev-only axe dependency (MPL-2.0) | **APPROVED (2026-12-18, RF-259)** | Owner approved keeping dev-only `@axe-core/playwright` + `axe-core` (`MPL-2.0`, test-time only, never bundled/shipped). See `docs/THIRD_PARTY.md` and `docs/evidence/RF-259.md`. |

---

## 8. Human Worst-Case Sign-Off (`RF-228`, 2026-12-15)

Covers Phase 19 (`RF-215`–`RF-227`). (Historical: tagging waited for `RF-239`, now done.)

| Scenario | Automated CI Spec | Manual Repetition Checklist |
| --- | --- | --- |
| Word / PDF pasted text (`•`, `▪`, `–`, unlabeled contact lines) | `e2e/rf216-word-pdf-paste-parsing.spec.ts`, `e2e/rf228-human-worst-case-signoff.spec.ts` | Copy a real `.docx` and `.pdf` resume into `/#/import`; verify name, email, phone, and bullets parse cleanly and original lines remain visible in Review. |
| Wrong file types (`.pdf`, `.docx`, binary files) | `e2e/rf215-pdf-word-import-guidance.spec.ts`, `e2e/rf228-human-worst-case-signoff.spec.ts` | Upload and drag-drop a `.pdf` and `.docx` on `/#/import`; verify plain-language copy-and-paste instructions appear with zero crashes. |
| Empty or incomplete export guard | `e2e/rf217-empty-resume-warnings.spec.ts` | Create a blank resume and click Compile PDF, Export PDF, and Export `.tex`; verify clear warning dialog and working `Export anyway` escape hatch. |
| Blocked storage / private browsing | `e2e/rf222-blocked-storage.spec.ts` | Open in a private window or with IndexedDB blocked; verify plain-language explanation, disabled create actions, working local draft download, and no `Offline ready` claim. |
| Storage quota nearly full / full | `e2e/rf228-human-worst-case-signoff.spec.ts`, `src/modules/storage/storageResilience.test.ts` | Simulate low browser storage quota; verify quota warning surfaces in Editor/Settings and local backup/draft export remains available. |
| Deleted in another tab / unknown resume ID | `e2e/rf221-missing-or-deleted-resume.spec.ts` | Open the same resume in two tabs, delete in Tab B, then edit/save in Tab A; verify `Save as new copy` preserves typed text and opening a deleted ID shows a clear not-found screen. |
| 390 px phone touch targets & viewport ergonomics | `e2e/rf224-mobile-ergonomics.spec.ts` | Inspect on a 390 px viewport (or iOS Safari / Android Chrome); verify all interactive controls are >= 44 px, inputs >= 16 px (no iOS zoom), zero horizontal overflow, and sticky `Preview PDF` shortcut works. |
| Keyboard-only flow, focus transfer & live announcements | `e2e/rf225-focus-and-announcements.spec.ts`, `e2e/rf228-human-worst-case-signoff.spec.ts` | Complete Create -> Edit -> Save -> Navigate using only `Tab`, `Shift+Tab`, `Enter`, and `Space`; verify visible focus rings, `h1` focus on route changes, and screen-reader status announcements. |
| Odd / Unicode / Sinhala / emoji export file names | `e2e/rf226-safe-export-filenames.spec.ts`, `e2e/rf228-human-worst-case-signoff.spec.ts` | Export `.pdf` and `.tex` from titles with accents, quotes, slashes, Sinhala, and emoji in Chrome, Edge, and Firefox; verify ASCII-safe `<stem>-YYYY-MM-DD.<ext>` or `resume-YYYY-MM-DD.<ext>` (never `download`). |

---

## 9. Third-Audit Sign-Off (`RF-239`, 2026-12-16)

Covers Phase 20 (`RF-229`–`RF-238`). All post-audit fix-plan sign-off tasks (`RF-214`, `RF-228`, `RF-239`) are now complete on the candidate branch; public release tagging (`RF-155`) followed once the PRs were reviewed and green CI on `main` and deployment verification were in place; the tag `v0.1.0` now exists.

| Scenario | Automated CI Spec | Manual Repetition Checklist |
| --- | --- | --- |
| Per-route & per-resume `document.title` and editor `<h1>` | `e2e/rf229-page-titles-and-editor-heading.spec.ts`, `e2e/rf239-third-audit-signoff.spec.ts` | Visit Dashboard, Create, Import, Templates, Settings, 404, and an open resume; verify distinct browser tab titles, resume-named `<h1>`, and live updates after renaming. |
| Empty / incomplete entries refused in every section | `e2e/rf230-entry-validation.spec.ts`, `e2e/rf239-third-audit-signoff.spec.ts` | Click Add then Save without filling required fields in Experience, Education, Projects, and Certifications; verify inline messages and zero false `Saved ...` statuses. |
| In-app navigation guard while edits are unsaved | `e2e/rf231-unsaved-navigation-guard.spec.ts`, `e2e/rf239-third-audit-signoff.spec.ts` | Type in Summary and immediately click Dashboard or press Back; verify `Stay`, `Save and leave`, and `Leave without saving` work and the prompt disappears after autosave confirms. |
| Templates page target-resume picker | `e2e/rf232-templates-target-resume.spec.ts`, `e2e/rf239-third-audit-signoff.spec.ts` | With 0 resumes verify `Create resume` CTA; with 3 resumes select a non-default resume, apply a template, verify the banner names it and `Open editor` opens that resume. |
| Offline PDF viewer load failure recovery | `e2e/rf233-offline-pdf-viewer-fallback.spec.ts` | Go offline before the PDF.js chunk is cached and click Compile PDF; verify plain-language explanation + `Retry` (never `Failed to fetch dynamically imported module`), `Export PDF` stays enabled, and `Retry` recovers online. |
| ATS content-sufficiency gate on near-empty resumes | `e2e/rf234-ats-content-sufficiency.spec.ts` | Compile a resume with only name and email; verify `Not enough content to assess` (`Pass: 0`) rather than `Pass: 6`, then add a section and verify full ATS checks run. |
| Explicit custom LaTeX mode notice in structured forms | `e2e/rf235-custom-mode-form-banner.spec.ts`, `e2e/rf239-third-audit-signoff.spec.ts` | Switch to custom LaTeX mode; verify sticky warning banner above forms and preview header badge, editable fields, `Compare`, and `Return to generated mode`. |
| Plain-language backup/restore wording & Replace-all safety backup | `e2e/rf236-plain-backup-restore.spec.ts`, `e2e/rf239-third-audit-signoff.spec.ts` | Import corrupt JSON and non-ResumeForge JSON; verify plain guidance. Import a valid backup; verify focus moves to preview, local date, per-mode impact text, and `Download safety backup first` on `Replace all`. |
| Unified terminology & `Copy of` / `Copy N of` duplicates | `e2e/rf237-terminology-and-duplicate-names.spec.ts`, `e2e/rf239-third-audit-signoff.spec.ts` | Verify consistent `Create resume`, `Open editor`, and `Export backup` labels across routes and verify duplicating a resume twice yields `Copy of ...` and `Copy 2 of ...`. |
| Mobile 390 px PDF preview & full-screen view | `e2e/rf238-mobile-pdf-preview.spec.ts` | Compile on a 390 px phone viewport; verify Fit-width default, readable inline canvas, and `Full screen` overlay with pinch-zoom, page/zoom controls, and `Export PDF`. |

---

## 10. Visual Density & Layout Redesign Sign-Off (`RF-244`, 2026-12-16)

Covers Phase 21 (`RF-240`–`RF-244`). Resolves every finding from the live browser UI/UX visual audit across desktop (1440×900) and mobile (390×844) in light and dark themes.

| Scenario | Automated CI Spec | Manual Repetition Checklist |
| --- | --- | --- |
| Header navigation hierarchy & single-row mobile bar | `e2e/rf244-ui-density-and-layout.spec.ts`, `e2e/rf171-shell-routing-theme-offline.spec.ts` | On 1440 px desktop confirm Brand + Primary nav sit left and Theme toggle sits far right; on 390 px mobile confirm header stays single-row (`<= 64 px`) and route navigation focuses `<h1>` without a full-width card outline. |
| Compact editor top chrome & balanced desktop split pane | `e2e/rf244-ui-density-and-layout.spec.ts`, `e2e/rf209-editor-workspace-layout.spec.ts` | Open a resume at 1440×900; confirm merged title/status/actions toolbar, compact horizontal Getting started bar, Contact `Full name` visible above the fold, and Email/Phone fields not clipped. |
| Streamlined PDF preview pane & zero technical clutter | `e2e/rf244-ui-density-and-layout.spec.ts`, `e2e/inline-template-selector.spec.ts` | Compile a resume on 1440×900; confirm compiled PDF canvas starts above the fold, zero `v1.0.0 · pdflatex` metadata appears, and `Fit width` has no `[0]` badge. |
| Proportional non-editor routes (`Dashboard`, `Create`, `Import`, `Templates`, `Settings`) | `e2e/rf244-ui-density-and-layout.spec.ts`, `e2e/rf189-dashboard-clean.spec.ts`, `e2e/rf232-templates-target-resume.spec.ts` | Confirm 3-col Dashboard resume grid with side-by-side status strips, `max-w-xl` Create card, 4-col Templates row without duplicate Target text or engine jargon, and zero horizontal overflow on 390 px mobile. |
| Accessibility & zero mobile sticky-button overlap | `e2e/rf244-ui-density-and-layout.spec.ts`, `e2e/rf212-axe-accessibility.spec.ts` | Verify zero axe violations in light/dark themes and confirm the mobile sticky `Preview PDF` button stays clear of editor controls. |

---

## 11. Deployed-Site Release Gate & Owner Waiver Sign-Off (`RF-259`, 2026-12-18)

Executed against the live GitHub Pages deployment at `https://ru5iru.github.io/ResumeForge/` (GitHub Actions deployment `8657272285`, `main` @ `0071242c2a614e9b2f73d66f740d4db61339e081`).

| Live-Site Check / Owner Decision | Status | Evidence |
| --- | --- | --- |
| Static endpoints & legal notices (`manifest.webmanifest`, `sw.js`, `LICENSE.txt`, `NOTICE.txt`, `THIRD_PARTY_NOTICES.txt`, `compiler/busytex/manifest.json`, `template-previews/manifest.json`) | **PASSING** | All 7 returned HTTP 200 on `https://ru5iru.github.io/ResumeForge/` (`docs/evidence/RF-259.md`) |
| Service Worker registration under `/ResumeForge/` base path | **PASSING** | `scope=https://ru5iru.github.io/ResumeForge/`, `script=https://ru5iru.github.io/ResumeForge/sw.js` |
| Type, navigate away, come back & reload | **PASSING** | Edited contact (`Ada Lovelace`) persisted across Settings, Dashboard, Editor, and full reload |
| Import -> review -> commit -> real BusyTeX WASM compile & PDF export | **PASSING** | Compiled in 20.8 s after live asset SHA-256 verification, painted 12,023 ink px, downloaded valid `%PDF-` (94,125 bytes) |
| ATS technical readability on live compiled PDF | **PASSING** | ATS inspector extracted `Grace Hopper` and email from the live compiled PDF |
| Axe accessibility on live site (light & dark) | **PASSING** | 0 violations across 5 routes × 2 themes (`#/`, `#/create`, `#/import`, `#/templates`, `#/settings`) |
| Offline reload of editor and lazy routes on live site | **PASSING** | After `Offline ready`, reloaded saved resume (`Grace Hopper`) and all 5 routes while offline |
| Desktop (1440×900) & mobile (390×844) layout on live site | **PASSING** | Desktop header `53 px` with right-aligned theme toggle; mobile header `57 px` with `0 px` horizontal overflow |
| Privacy & runtime errors on live site | **PASSING** | `externalRequests=0`, `pageErrors=0`, `consoleErrors=0` |
| Owner decision: dev-only `@axe-core/playwright` + `axe-core` (`MPL-2.0`) | **APPROVED** | Owner approved 2026-12-18 (test-time only, never bundled or shipped); recorded in `docs/THIRD_PARTY.md` |
| Owner decision: `RF-170-PDF-WORKER-JS-BUDGET` (`maxJsGzipBytes` 560 kB -> 950 kB) | **APPROVED** | Owner approved 2026-12-18 (lazy-loaded PDF.js worker; entry JS remains under 563.2 kB); recorded in `docs/PERFORMANCE_BUDGETS.json` |
| Owner decision: `RF-303-JS-BUDGET` (`maxJsGzipBytes` 950 kB -> 975 kB) | **APPROVED** | Owner approved 2026-12-21; `main` was already 955 kB (vendored PDF.js, CodeMirror, PDF worker); recorded in `docs/PERFORMANCE_BUDGETS.json` |

---

## 12. Phase 23 Deployed-Site Release Gate & `v1.0.0` Owner Sign-Off (`RF-302`, 2026-12-20)

Executed against the live GitHub Pages deployment at `https://ru5iru.github.io/ResumeForge/` (`main` @ `0b4ad64a393de15421e9f6f8aa6f4815c1307c14`, GitHub Actions run `50633915858`).

| Live-Site Check / Owner Decision | Status | Evidence |
| --- | --- | --- |
| Static endpoints & legal notices (7 URLs) | **PASSING** | `manifest.webmanifest`, `sw.js`, `LICENSE.txt`, `NOTICE.txt`, `THIRD_PARTY_NOTICES.txt`, `compiler/busytex/manifest.json`, `template-previews/manifest.json` all returned HTTP 200 |
| Live Service Worker registration & offline reload | **PASSING** | `scope=https://ru5iru.github.io/ResumeForge/`, `script=https://ru5iru.github.io/ResumeForge/sw.js`; offline reload rendered `ResumeForge` cleanly |
| Deployed commit shown in lazy Settings chunk | **PASSING** | Settings displayed `ResumeForge v0.1.0 (0b4ad64)` (`0 B` in entry bundle; entry headroom `1,079 B`) |
| Persistence across reload & real BusyTeX PDF compile + `.pdf`/`.tex`/`.txt` exports | **PASSING** | Persisted `Ada Lovelace`, compiled in `56.6 s`, painted `17,847` ink px, exported `%PDF-` (`100,197 B`), `.tex`, and `.txt` |
| Axe accessibility (`#/`, `#/create`, `#/import`, `#/templates`, `#/settings`) | **PASSING** | `0` violations across all 5 routes |
| Visual UI/UX audit (8 live-site screenshots: desktop light/dark, mobile `390×844`, `forcedColors: 'active'`) | **PASSING** | `0 px` mobile overflow, all 7 template thumbnails & Design controls verified, `0` defects (`docs/evidence/RF-300.md`) |
| Privacy & runtime errors on live site | **PASSING** | `externalRequests=0`, `pageErrors=0`, `consoleErrors=0` |
| Parallel CI (`RF-297`) & Firefox/WebKit smoke (`RF-298`) | **PASSING** | 3 consecutive green runs (`50631982910`, `50631992435` in `183 s` vs `497 s` baseline, `50633915858`); `firefox-smoke` & `webkit-smoke` PASS |
| Owner approval: Phase 23 decisions (`ADR-0008` No-Go, `RF-289` language tables, `RF-294`/`RF-251` download-on-request, `RF-295` No-Go on custom data pack for MVP, `RF-299` No-Go on paid cloud-device farms, `RF-301` release policy) | **APPROVED** | Owner approved 2026-12-20; recorded in `docs/adr/0008-non-latin-and-rtl-scripts.md` and `docs/evidence/RF-302.md` |
| Proposed release tag | **READY TO TAG (`v1.0.0`)** | `CHANGELOG.md` includes `## [1.0.0] - 2026-12-20` ready for owner version bump and `v1.0.0` tag |
