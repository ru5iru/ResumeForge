# QA report: changes since v1.0.0 (verification phase)

Date: 2026-12-26. Build: `main` at `b767971` (RF-321 merged). Browser: system Chrome (Playwright). Nothing was fixed in this phase.
Plan: `QA_PLAN_post_1.0.0.md`. Evidence: 266 screenshots, a result log of 241 cases (215 pass, 18 notes, 8 failures; every failure is classified below), and contact sheets.

## 1. Coverage
- Routes (Dashboard, Create, Import, Templates, Settings, not-found, Editor Content and Design, populated Dashboard) at 1920, 1440, 1366, 768 and 390 px, light and dark: layout, horizontal overflow, console errors, third-party requests, axe. No overflow, no console errors and no third-party requests at any size.
- All 12 templates compiled through the real compiler from the UI (sample resume, no photo), the photo templates with a photo, the five new templates with a dark page colour set, with hostile text (`_ & % # $ ^ { } ~ <`, accents), at 12 pt / 25 mm / Letter / relaxed (3 templates), and with long 2–3 page content (5 new templates, page images reviewed).
- Photo: default off, ATS note, PNG/JPEG/WebP, crop and zoom, alt text, shape, rejection of text/corrupt/empty files, 6000 px image, persistence across reload, no EXIF in the stored JPEG.
- Colours: swatches, low-contrast block (1.6:1 refused), invalid and injection hex refused.
- Spacing: six global controls, validation, per-section controls, preset keeps section values, Compact clamp and notice, hidden section removed, real compiles with heading gap and section gaps on 6 templates.
- Persistence: version restore, variant, full backup export and replace-all restore, reopen: photo, colours, heading gap and section spacing all survive.
- Templates page: zero, one and two resumes; target selection; apply. Editor header at 8 widths. Export menu keyboard behaviour. Forced-colours emulation. Production build: service worker, third-party requests. Budgets and docs.

## 2. Findings (open)
| ID | Sev | Area | Finding | Evidence |
|---|---|---|---|---|
| F-01 | S3 | Dashboard, dark theme | On the highlighted (last opened) resume card, the meta lines (template, updated date) are `#948d83` on `#22313c`, contrast 4.06:1 (needs 4.5:1). axe: 3 nodes at 390 px, dark. | `sweep/dashboard-populated/new-390-dark`, `DIAG/dashboard-390-dark` |
| F-02 | S3 | Editor | "Hide" on the Getting started checklist removes it with no visible way to bring it back, and it stays hidden after reload. | `A2/checklist-hide-show`, `A2__hidden.png` |
| F-03 | S3 | Docs | Stale statements: USER_GUIDE says "four built-in templates"; TEMPLATE_GUIDE says Photo header is "the only template that draws the optional headshot" (Photo sidebar and Europass-style also do); README status says `v0.1.0`; CHANGELOG `[Unreleased]` is empty although RF-303 to RF-321 landed. | grep of the docs |
| F-04 | S3 | Design tab at 390 px | Section order list shows truncated names ("Su…", "Exp…") because two buttons take the row. | `editor-design__new-390-dark.png` |
| F-05 | S4 | Header | At 1024 and 1280 px the editor header wraps to two rows (80 and 84 px). Known and outside the RF-311 target (1366 and up). | `I1/header-1024`, `I1/header-1280` |
| F-06 | S4 | All templates | Simple bullet sections (Languages, Achievements, Publications) have a larger gap under the heading than other sections. Exists on templates that predate 1.0.0. | `sheet_nophoto.png`, `sheet_long_all.png` |
| F-07 | S4 | Photo sidebar | After page 1 the left third of each page is empty, because the sidebar is on the first page only. By design, but wastes space on long resumes. | `sheet_long_all.png` |
| F-08 | S4 | Templates page | With no saved resumes the Classic card is marked "Selected" although nothing is selected. | `templates__new-390-light.png` |
| F-09 | S4 | Photo | A 40 px image is accepted without any low-resolution warning (it is upscaled and looks soft). | `J3/tiny-image` |
| F-10 | S4 | Offline status | The text "Network connection was lost before compiler assets finished caching" shows when the compiler download was never started. | `F2/offline-indicator-dashboard.png` |
| F-11 | S4 | Compile errors | A non-Latin name (Sinhala) gives the expected clear error, but the message is repeated and one line reads "Non-Latin text (line 18: )" with an empty excerpt. | `K7/photoHeader/hostile-name.png` (first run) |
| F-12 | S4 | Photo dialog | "Use this photo" looks disabled while the description field is focused (it works when clicked). | `J2__crop-dialog.png` |

## 3. Failures that are not product defects
- E2 low-contrast: the block works (screenshot shows "Text contrast 1.6:1 (needs 4.5:1)" and no save); my selector was wrong.
- L axe-dark (25 nodes): not reproducible (0 nodes after apply, checked twice); caused by measuring mid theme switch.
- K7 Europass/Executive: the first run used a Sinhala name (expected error); a rerun with Latin special characters passes on all five templates.
- F2 offline reload: by design, the shell is cached only after "Download compiler"; covered by e2e rf204 and rf213 (pass in the full run).
- White "dark page" PDFs for Photo header and Photo sidebar in the first run: screenshot taken before the canvas painted; repeated runs and a waiting run show the dark page on all five templates.
- v1.0.0 baseline: Dashboard, Create and Import compare; Templates, Settings and the editor baselines are invalid (React error from the shared `node_modules` in the baseline checkout), so those were reviewed against the plan only.

## 4. Not verified
Firefox and WebKit (CI smoke only), a real screen reader, real Windows High Contrast (emulation only), the live site (unreachable), the page-fit wording for 2 or more pages, the update banner, and a baseline of the editor at v1.0.0.

## 5. Proposed fixes (next phase, awaiting go-ahead)
F-01 raise the muted text token on tinted cards in dark; F-02 add a "Show checklist" control; F-03 update the four docs and the changelog; F-04 stack the section order buttons at narrow widths; F-08 hide the Selected state with no target; F-10 and F-11 wording; F-09 low-resolution hint. F-05 to F-07 and F-12: owner decision or leave.
