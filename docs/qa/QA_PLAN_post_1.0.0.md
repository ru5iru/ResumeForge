# QA plan: changes since v1.0.0

Scope: every change on `main` after the `v1.0.0` tag (RF-303 to RF-321, 177 files). Date: 2026-12-25. Method: verification first (no fixes), then a findings report, then fixes with re-verification.

## 1. Approach
- Browser: system Chrome through Playwright (sandbox limits: no Firefox/WebKit locally; CI already runs them as smoke).
- Evidence: a screenshot for every case, stored per case, viewport and theme. Result log in JSONL (PASS, FAIL, or NOTE with detail).
- Comparison: (a) light against dark, (b) 1920, 1440, 1366, 768 and 390 px widths, (c) v1.0.0 build against current build for pages that existed before (Dashboard, Create, Editor, Templates, Import, Settings, not-found), (d) compiled PDF page images for each new template.
- Checks on every case: no console errors or page errors, no failed requests, no horizontal overflow, axe violations (light and dark) on the main screens.
- Verification does not change source. Findings get a severity (S1 blocker, S2 major, S3 minor, S4 cosmetic).

## 2. Feature inventory and test cases

### A. Workbench and Create page (RF-303)
- A1 Editor toolbar is one compact row; Export menu opens, lists formats, closes with Escape, returns focus.
- A2 Getting-started checklist is slim and auto-hides when complete; can be reopened.
- A3 Create page: two-column layout, blank form with starter template choice, sample, import entry; validation of empty title.
- A4 Wide-screen layout (1920) uses the space; colour states (hover, focus, disabled) are visible.
- A5 Compared with v1.0.0: Dashboard, Create, Editor screenshots side by side.

### B. Custom spacing (RF-304) and section spacing (RF-321)
- B1 Spacing presets and Customize disclosure: all 6 controls (line, paragraph, section, entry, bullet, heading gap), bounds, step, per-control reset, reset all.
- B2 Validation errors for out-of-range, non-numeric and off-step values; alert and aria-invalid.
- B3 Selecting a preset clears global overrides only; per-section values survive.
- B4 Spacing by section: each visible section has two inputs; count text; per-control and reset-all; hidden sections absent; custom section appears.
- B5 Persistence: save, reload, backup export then restore, duplicate, version history restore, variant.
- B6 Template limits: Compact narrows ranges; switching Classic to Compact clamps and shows the notice.
- B7 Compile: classic, modern, compact, executive, europassStyle, photoSidebar with extreme values compile and change the page; LaTeX source contains the gaps.
- B8 Documents without the fields: LaTeX identical (unit golden hashes) and PDF identical page count.

### C. Copy declutter (RF-305)
- C1 Dashboard, Import, Settings, Templates and not-found show the shortened copy; every privacy or safety disclosure is still present (local-only storage, import untrusted, clear data).
- C2 Compared with v1.0.0 screenshots.

### D. Page fit (RF-306)
- D1 Design form shows page count and fit hint after compile; says stale after a layout change; singular and plural wording.

### E. Colours (RF-307)
- E1 Swatches and custom hex for background, text, heading; live preview of chosen colours.
- E2 Contrast below 4.5:1 blocks save with an error; Clear colours resets.
- E3 Dark page compiles (all 12 templates through unit/e2e; spot-check 3 visually).
- E4 Invalid hex rejected; hex with injection characters rejected.

### F. Offline and update UI lazy loading (RF-308)
- F1 Service worker registers; offline indicator appears when offline; Dashboard offline status; update banner path.
- F2 Offline reload of Dashboard and Editor works.

### G. CI (RF-309)
- G1 Workflow has push trigger limited to main and pull_request; deploy main-only (static check).

### H. Forced colours and hover (RF-310)
- H1 forced-colors emulation: current nav item distinguishable, hover outline visible, swatches show colour.
- H2 Hover state visible in light and dark on buttons, cards, nav.

### I. Editor header on one row (RF-311)
- I1 1366, 1440, 1600, 1799: header is one row; "Updated" text in tooltip. 1800 and 1920: shown inline. 1280 and 1024: record behaviour (known wrapping).
- I2 Keyboard focus order through header actions.

### J. Photo (RF-312 to RF-314)
- J1 Off by default; ATS note present; Choose photo button.
- J2 Upload PNG, JPEG, WebP; crop with zoom and pan; shape circle/square; alt text; saved and persisted.
- J3 Rejects non-image, oversized, corrupt, tiny files with a clear message; focus handling.
- J4 Remove photo; unrelated saves keep the photo; reload keeps it.
- J5 EXIF stripped (stored JPEG has no EXIF); stored size under the limit.
- J6 Template that does not support photos shows the note.
- J7 Photo travels through backup, restore, duplicate, version history.

### K. New templates (RF-315 to RF-319)
- K1 Gallery: 12 cards, preview images load, labels (Single-column ATS or Two-column layout), keyboard use.
- K2 For each of photoHeader, photoSidebar, europassStyle, executive, creative: compile the sample resume, with and without a photo, light and a dark colour set; render page images; text extraction in reading order; no overflow past margins (visual).
- K3 Long content: 2+ pages for each new template; page breaks sane (no orphan heading, no clipped sidebar).
- K4 Empty resume compiles (one blank page) for each.
- K5 Accent colours: all accents on each new template compile.
- K6 Fonts and sizes: minimum and maximum font size, both page sizes (A4, Letter), margins min and max.
- K7 Special characters, Sinhala/Unicode names, very long names and URLs.

### L. Templates page target (RF-320)
- L1 Several resumes: no default target, Use buttons disabled, hint shown; choose then apply; notice about reset options.
- L2 One resume: preselected. Zero resumes: preview only.
- L3 Applying a template to a resume with photo/colours/section spacing keeps data and shows clamped notices.

### M. Cross-cutting regression of v1.0.0 flows
- M1 Create blank, sample, import JSON, import text; edit each section; reorder; hide; custom section; export PDF/LaTeX/JSON; backup and restore; delete.
- M2 Responsive sweep of all routes at 390, 768, 1366, 1920 in both themes: overflow, clipped text, overlap.
- M3 Accessibility: axe on every route and key dialogs; keyboard-only path through create, edit, design, compile.
- M4 Privacy: no network requests to third parties during the whole run.
- M5 Performance budgets: entry bundle, template previews total, JS gzip budget.
- M6 Documentation accuracy: USER_GUIDE, DATA_MODEL and TEMPLATE_GUIDE statements match behaviour (template count, spacing wording).

## 3. Exit criteria
Every case has a result and a screenshot (or a stated reason); all S1 and S2 findings fixed and re-verified; S3 and S4 fixed or recorded; final `npm run check` and full e2e pass.
