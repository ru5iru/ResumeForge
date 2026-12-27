# QA report, round 2 (after RF-331)

Date: 2026-12-27. Plan: `docs/qa/QA_PLAN_round2.md`. Build: `main` plus RF-329 to RF-331, dev server, Chromium on Linux (headless system Chrome).
Screenshots (about 640) and raw results stay outside the repository.

## 1. Result in one paragraph
No product defect was found. Every visible control on 16 page states was activated at least once (768 controls listed, 1,579 activations including one level of menus and dialogs). 1,455 passed, 36 are notes, and 88 failed. All 88 failures were traced to the test harness, not to the app (section 3). The functional flows and the accessibility sweep passed. Two minor polish observations are listed in section 4.

## 2. Coverage
| Area | States | What was done |
|---|---|---|
| Dashboard | empty, with a resume (1440 and 390 px) | every button and link, card actions (variant, rename, backup, delete), reminder dismiss |
| Create, Import | 1440 px | every control, template and paper pickers, parse flow |
| Templates | 1440 and 390 px | all 12 Use buttons, target selector, Open editor |
| Settings | 1440 and 390 px | every control, delete-all gate, backup export |
| Editor Content | 1440 and 390 px, details open | contact, section nav, checklist steps, version history, template picker, preview and export controls |
| Editor Design | 1440 and 390 px, details open | spacing, section spacing, colours, photo, section order, visibility |
| Editor Preview | 390 px | compile, viewer, ATS, source |
| Flows | q21 | create blank, add and remove entries in all 11 sections, dashboard card actions, persistence after reload, export menu and .tex, text import, theme cycle, full backup, keyboard focus rings |
| Accessibility | q21 | axe (WCAG 2 A and AA plus best practice) on 6 routes, light and dark, 1440 and 390 px: no serious or critical violation |

## 3. Failures, all classified as harness
- About 60: controls inside a closed `<details>` element report a layout box in headless Chrome, so the crawler tried to fill them and timed out (for example Line height and the spacing fields). The crawler was fixed to skip them, and the editor states were re-run with every `<details>` opened. Those re-runs have no such failures.
- About 20: a later step lost its page because an earlier step timed out and closed it ("target closed").
- "Skip to main content": hidden until focused; works from the keyboard (checked by hand).
- "License": works; the logged 404 is the browser requesting a favicon on the text page.
- "Getting started ..." as a child of a link: the re-opened page had not finished loading.
- "Type DELETE ALL" fill: control index changed after re-setup.
- One "no accessible name" report was the Save version button inside a closed details; it has the name "Save version".
- Theme-cycle and full-backup flow errors in q21 were test mistakes (selector and a second sample creation); both checked by hand and work.

## 4. Observations (not defects)
| Id | Severity | Observation |
|---|---|---|
| R2-01 | S4 | Version history shows its title twice: the closed-disclosure label and a heading inside the panel. |
| R2-02 | S4 | At 1440 px the checklist steps "Preview" and "Export" give no visible feedback, because the preview is already on screen. At 390 px they switch to the Preview tab as intended. |

## 5. Not covered
Firefox and WebKit locally, real screen readers, Windows High Contrast, real touch devices, the live site.
