# QA plan, round 2 (after RF-331)

Date: 2026-12-27. Build under test: `main` plus RF-329 to RF-331 (dev server, Chromium on Linux).
Goal: click every control on every page and editor tab, then check the functional flows that sit behind them.

## 1. Method
1. **Control crawl.** For each state below, list every visible interactive control (button, link, tab, switch, checkbox, radio, slider, input, select, textarea, summary). For each control, reload the state, perform one action (click, fill, select or arrow key), wait 450 ms, and record: page errors, console errors, whether anything observable changed (URL, DOM size, open dialogs and menus, focus, theme). Controls that open a menu or dialog are crawled one level deeper (each new control inside is activated in a fresh state). Destructive controls (delete, remove, clear, reset, restore, replace) run with confirmations accepted, then the browser context is rebuilt. Controls with no accessible name are failures. External links are listed but not followed.
2. **Functional flows** (specs q21 onward): create, edit every section type, reorder, autosave and reload, history and restore, variants, duplicate, rename, delete, import and backup restore, exports, compile, theme and settings, keyboard navigation, photo, colours, spacing, templates.
3. **Accessibility pass** with axe on every state, light and dark.
4. Screenshots for every control that changed something. They are kept outside the repository and never committed.

## 2. States crawled
Dashboard (empty, with a resume), Create, Import, Templates, Settings, Editor Content, Editor Design at 1440 px; Dashboard, Editor Content, Design and Preview, Settings and Templates at 390 px.

## 3. Pass criteria
No page error or console error; every named control does something observable or is recorded as NOTE with a reason; no control without an accessible name; no horizontal overflow; axe clean for serious and critical rules.

## 4. Out of scope or not possible here
Firefox and WebKit locally, real screen readers, Windows High Contrast, the live site, real touch devices.
