# ResumeForge End-User Guide

ResumeForge is a local-first resume builder and LaTeX authoring workspace that runs completely inside your web browser. You do **not** need developer tools, a LaTeX installation, or an account to author resumes and export `.tex` or local `.pdf` files.

---

## 1. Using and Installing ResumeForge

### Browser Mode (Chrome, Edge, and Firefox — Current)

- Open ResumeForge directly in **Google Chrome**, **Microsoft Edge**, or **Mozilla Firefox**.
- All structured editing, local IndexedDB storage, deterministic import, local PDF preview, `.tex` export, ATS technical readability checks, and full JSON backup/restore run locally in your browser tab.

### Desktop App Install (Planned — Chrome and Edge)

- Standalone desktop PWA installation with full offline reload support and PNG/Apple touch icons is planned in `RF-203`–`RF-205`.
- Currently, the Service Worker is not registered at startup and the app is not yet available offline after a page reload.

---

## 2. Creating, Importing, and Editing Resumes

### Starting a Resume

- **New blank resume:** From the Dashboard, click **New resume** (or open **Create**), enter a title, choose A4 or Letter, and click **Create blank resume**.
- **Import existing text:** On the **Create** page, paste plain resume text or upload a `.txt` file. Need a starting format? Click **Download sample .txt** (`resumeforge-sample-resume.txt`), replace the placeholder details in any local text editor, and upload it back.
- **Review imported content:** ResumeForge parses your text deterministically without inventing or altering facts. Ambiguous or unclassified lines are shown in the review screen so you can accept, edit, or discard them before creating the resume.

### Editor Modes

ResumeForge supports two editing modes:

1. **Structured Mode (Default):**
   - Edit Contact, Summary, Experience, Education, Skills, Projects, Certifications, and optional sections through guided forms. Click each section's **Save** button to persist changes to IndexedDB (automatic background autosave is scheduled in `RF-192`).
   - Choose one of the four built-in ATS-oriented templates (**Classic**, **Modern**, **Professional**, or **Academic**) and adjust typography, margins, section visibility, and section order.
   - ResumeForge automatically generates clean, escaped LaTeX source from your structured data.

2. **Custom LaTeX Mode:**
   - Open the **LaTeX Source** workspace to edit the `.tex` file directly.
   - Once you edit custom LaTeX, ResumeForge enables a **divergence guard** so your manual LaTeX changes are never silently overwritten by structured form edits.
   - You can explicitly **Regenerate from Structured Data** (with confirmation) if you want to discard custom LaTeX edits and return to automatic template generation.

---

## 3. Compiling PDFs and Checking ATS Readability

1. Click **Compile PDF** in the preview pane to generate a selectable-text PDF locally in your browser.
   - **Current interim generator:** ResumeForge currently uses a browser-local deterministic ASCII PDF generator rather than a full WebAssembly TeX engine (`BusyTeX` integration is scheduled in `RF-197`–`RF-199`).
   - If your resume contains characters the interim generator cannot encode (such as `é`, `€`, or Sinhala), ResumeForge displays a specific alert listing those characters and blocks PDF export so nothing is silently dropped. You can still use **Export .tex** to keep full Unicode text.
2. Use the preview controls to zoom and step through pages. Diagnostics currently report syntax, sandbox (`\write18` and external path reads), and unencodable-character errors; full TeX compiler logs arrive with `RF-199`.
3. Open the **ATS Validation** panel to review technical readability checks:
   - Text extractability (no image-only PDFs)
   - Contact details readability
   - Standard section headings
   - Logical reading order and text completeness

> **Important:** ATS checks verify *technical PDF readability* only. ResumeForge never claims or guarantees ATS ranking, recruiter scoring, or hiring outcomes.

---

## 4. Exporting, Backing Up, and Restoring Data

All resumes live locally in your browser's IndexedDB storage — nothing is uploaded to any server. Because browser storage can be cleared if you wipe browser site data or run low on disk space, keep regular local backups:

- **Export PDF (`.pdf`):** Downloads the compiled PDF matching your latest successful compile (blocked when outdated or when unencodable characters are present).
- **Export LaTeX (`.tex`):** Downloads the exact `.tex` source file.
- **Export Full Backup (`.json`):** Exports all local resumes, overrides, versions, and preferences from the **Settings** screen. *(Single-resume JSON backup export UI is planned in `RF-206`.)*
- **Restore from Backup:** Open **Settings**, select a ResumeForge `.json` backup file, inspect the **Restore Preview** (counts and conflict summary), choose **Merge** or **Replace**, and confirm.
- **Security Note:** Backup `.json` files are **unencrypted plaintext**. Store them in a private folder or encrypted drive.
- **Delete Local Data:** You can delete individual resumes from the Dashboard or clear all local ResumeForge data from **Settings**.

---

## 5. Offline Status and Updates

- The status indicator on the Dashboard and Settings probes your browser's live Service Worker and Cache Storage state.
- Currently, it reports **Not available offline yet** because Service Worker registration, app-shell/compiler precaching, and the non-disruptive update banner are scheduled for `RF-203`–`RF-205`. Once those tasks ship and local assets are cached, the indicator will report **Offline Ready**.

---

## 6. Known Limitations and Known Issues

### Product Design Boundaries
- **No cloud sync or accounts:** Data stays on the device and browser profile where you created it. Move resumes between devices using JSON backup export/import.
- **No AI rewriting or fact generation:** Parsing and templates are 100% deterministic; ResumeForge never invents dates, roles, or metrics.
- **Plaintext local storage and backups:** IndexedDB data and exported JSON backups are not encrypted by ResumeForge.
- **Supported LaTeX scope:** Arbitrary external CTAN packages and shell-escape (`\write18`) commands are disabled for security and offline reliability.

### Current Known Issues (Tracked in `docs/AUDIT_FIX_PLAN.md`)
- **Interim ASCII PDF generator (`RF-197`–`RF-200`):** BusyTeX WebAssembly compilation is not yet wired into the live preview; non-ASCII characters (e.g., `é`, `€`, Sinhala) block PDF export with a visible list of affected characters rather than silently disappearing.
- **Offline reload & PWA install (`RF-203`–`RF-205`):** Service Worker registration, precaching of hashed app assets, install icons, and the update banner are not active yet.
- **Single-resume backup & version history UI (`RF-206`–`RF-207`):** Only full-workspace JSON backup/restore is currently exposed in the UI.
- **Manual saves in editor (`RF-192`–`RF-193`):** Automatic debounced autosave and custom LaTeX draft recovery are not yet wired; click Save in each section before leaving.
