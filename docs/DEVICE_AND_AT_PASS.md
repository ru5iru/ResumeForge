# Real-Device and Screen-Reader Evidence Pass (`RF-299` / `RF-300`)

This guide lets any tester or maintainer run a repeatable manual verification pass on real devices, real browsers, and real assistive technologies without outside help, and record structured evidence for `docs/BROWSER_SUPPORT_MATRIX.md` and release gates (`RF-300`, `RF-302`).

> **Privacy rule (mandatory):** Use **synthetic data only** (for example the built-in Sample Resume: `Jordan Taylor`, `jordan.taylor@example.invalid`, `+1 (555) 010-0199`). Never enter real personal contact details, real employment history, or private files into test reports, screenshots, or GitHub issues.

---

## 1. Target Matrix (Items to Cover)

Every release pass should record **PASS**, **FAIL (with issue link)**, or **WAIVED (owner)** for each row:

| Environment | Browser | Assistive Tech / Mode | Priority |
|---|---|---|---|
| Windows 11 (x64) | Chrome or Edge (latest) | Keyboard-only + **NVDA** (latest) | Required |
| Windows 11 (x64) | Firefox (latest) | Standard + **Forced Colours (High Contrast)** | Required |
| macOS (latest) | Safari (latest) | Keyboard-only + **VoiceOver** | Required (if Mac available) |
| iOS (real iPhone) | Safari + Home Screen PWA | Touch + **VoiceOver** | Required (if iPhone available) |
| Android (real phone) | Chrome + Installed PWA | Touch + **TalkBack** | Recommended |

Record exact versions in the report:
- Device model & RAM (e.g., `iPhone 14, iOS 18.2`, `ThinkPad X1, Windows 11 24H2`)
- Browser exact version (e.g., `Safari 18.2`, `Firefox 134.0`, `NVDA 2024.4`)
- ResumeForge URL & commit/version shown in the app

---

## 2. Step-by-Step Test Scripts

### Script A — First-Run Onboarding, Landmarks & Keyboard/Screen-Reader Navigation
1. Open ResumeForge in a fresh private window (or cleared site data).
2. Press `Tab` once from the top of the page.
   - **Expected:** A visible **Skip to main content** link receives focus; pressing `Enter` moves focus to `<main>` without breaking the `#/` hash route.
3. Verify landmarks (`banner`, `navigation`, `main`) and heading hierarchy (`h1` on every page) using NVDA (`D` / `H`) or VoiceOver Rotor (`Landmarks` / `Headings`).
4. Click **Try sample resume** on the empty Dashboard.
   - **Expected:** Opens `/#/editor/<id>` directly with synthetic `Jordan Taylor` data; screen reader announces the editor page heading.

### Script B — Structured Editor, Validation Focus, Undo & Autosave
1. In **Contact**, enter an invalid email (`not-an-email`) and click **Save contact** (or press `Enter`).
   - **Expected:** Inline error explains the expected format (`name@example.com`), focus moves to the Email input, and no "Saved" status is announced.
2. Fix the email to `jordan.taylor@example.invalid` and save.
   - **Expected:** Status announces saved; reload the page and confirm the edit persisted.
3. Open **Experience**, remove one bullet or entry, and activate **Undo** in the live status banner using keyboard/AT.
   - **Expected:** Removed item is restored in its original position and focus never drops to `<body>`.

### Script C — Templates, Design Tab & Forced Colours / High Contrast
1. Open **Templates** from top navigation.
   - **Expected:** All 12 templates render thumbnails with `Best for`, `Length`, and `Density` guidance.
2. Enable Windows **Contrast Themes** (Forced Colours) or browser forced-colours emulation.
   - **Expected:** Active navigation link, active editor tab (`Content` / `Design` / `Preview`), selected section, and selected template card remain clearly distinguishable with borders/outlines.
3. Return to the Editor **Design** tab, change Font size or Accent colour, and confirm no horizontal page scroll at `360 px`–`390 px` mobile width.

### Script D — Compiler Download, PDF Compile & Exports
1. Click **Compile PDF** (accepting the ~125 MB compiler download prompt if shown).
   - **Expected:** Download progress displays asset count and MB progress; BusyTeX compiles locally and paints a readable PDF preview on canvas.
2. Test **Zoom in**, **Zoom out**, and page navigation controls.
3. Click **Export PDF**, **Export .tex**, and **Download plain text**.
   - **Expected:** All three files download locally; the PDF opens with selectable text matching the resume.

### Script E — Import Review & Backup/Restore
1. Open **Import**, click **Download sample .txt**, then upload that `.txt` file (or paste synthetic text).
   - **Expected:** Review screen shows parsed fields and preserves unmatched lines; committing opens the new resume in the Editor.
2. Open **Settings**, click **Export backup (.json)**, then import that backup in **Merge** mode.
   - **Expected:** Preview dialog shows counts before writing; no personal data or network errors occur.

### Script F — Offline Reload & PWA Installability
1. In **Settings** (or Dashboard), wait until offline readiness reports **Offline ready**.
2. Enable **Airplane Mode** (or DevTools Network -> Offline) and reload the page.
   - **Expected:** App shell loads from cache, saved resumes open, editing saves to IndexedDB, and **Compile PDF** still succeeds offline.
3. On desktop Chrome/Edge or iOS/Android, test **Install app** / **Add to Home Screen** and confirm the icon and standalone launch work.

---

## 3. Evidence Format

Submit results using the GitHub issue template **Device & Screen-Reader Pass Report** (`.github/ISSUE_TEMPLATE/device-and-at-report.yml`) or paste this table into `docs/evidence/RF-300.md`:

```markdown
| Device / OS | Browser | AT / Mode | App Commit | A | B | C | D | E | F | Notes / Issue Links |
|---|---|---|---|---|---|---|---|---|---|---|
| Example: ThinkPad / Win 11 24H2 | Chrome 132 | NVDA 2024.4 | `abc1234` | PASS | PASS | PASS | PASS | PASS | PASS | None |
```

---

## 4. Automation Spike: NVDA & VoiceOver with Guidepup

### Can Guidepup run in this repository's CI?
- **Current CI (`ubuntu-latest`)**: **No.** `@guidepup/guidepup` automates macOS VoiceOver and Windows NVDA only; it does not support Linux (`orca`).
- **Windows (`windows-latest`)**: **Possible with caveats.** Guidepup can install and drive NVDA on `windows-latest` runners (`2×` GitHub Actions minute multiplier), but virtualized desktop focus, audio-driver quirks, and occasional timing flakes make it unsuitable as a blocking PR check without dedicated maintenance.
- **macOS (`macos-latest`)**: **Possible but expensive.** VoiceOver automation requires `macos-latest` (`10×` GitHub Actions minute multiplier) and is sensitive to AppleScript/macOS point-release announcement changes.

### What Guidepup cannot cover
- **iOS VoiceOver** (Safari touch gestures, rotor, software keyboard overlap, Home Screen PWA).
- **Android TalkBack** (touch exploration, Chrome PWA).
- **Real mobile hardware constraints** (3–4 GB RAM pressure during `125 MB` BusyTeX WASM init, real 7-day Safari/iOS IndexedDB eviction in `RF-296`).
- **Human comprehension** (whether screen-reader verbosity or reading flow actually makes sense to a real user).

### Recommendation (`[Owner decision]`)
- **Paid cloud-device farms (BrowserStack / Sauce Labs) and macOS Guidepup CI**: **NO-GO for MVP** (cost and maintenance overhead exceed benefit for a local-only open-source PWA).
- **Recommended path**: Use this manual script + GitHub issue template for release gates (`RF-300`), keep automated `axe-core` + keyboard/focus/forced-colours Playwright suites (`RF-212`, `RF-256`) on `ubuntu-latest`, and revisit an optional non-blocking Windows NVDA Guidepup job only if the owner approves `windows-latest` CI minutes post-MVP.
