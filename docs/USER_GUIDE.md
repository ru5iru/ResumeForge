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
- **Import existing text:** Open **Import** in the top navigation, paste plain resume text or upload a `.txt` file. Need a starting format? Click **Download sample .txt** (`resumeforge-sample-resume.txt`), replace the placeholder details in any local text editor, and upload it back.
- **Review imported content:** ResumeForge parses your text deterministically without inventing or altering facts. Ambiguous or unclassified lines are shown in the review screen so you can accept, edit, or discard them before creating the resume.

### Editor Modes

ResumeForge supports two editing modes:

1. **Structured Mode (Default):**
   - Edit Contact, Summary, Experience, Education, Skills, Projects, Certifications, and optional sections through guided forms. Changes are saved automatically a moment after you stop typing, and each section's **Save** button saves immediately. The editor has **Content** and **Design** tabs (and **Preview** on narrow screens).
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
- **Single-resume backup:** Use **Export backup** on a resume card in the Dashboard to download one resume as a `.json` file.
- **Rename, version history and undo:** Rename a resume from the Dashboard. **Version history** in the editor lists earlier saved versions with a preview; restoring one first saves a safety copy of what you have now. Removing a role, bullet, link or section shows an **Undo** notice right away. Removals of unsaved drafts can be undone only until you reload the page.
- **Delete Local Data:** You can delete individual resumes from the Dashboard or clear all local ResumeForge data from **Settings**.

---

## 5. Offline Status and Updates

- The status indicator on **Settings** reports **Offline Ready** once the app and the PDF compiler are saved on this device. After that, the Dashboard, editor, import, templates, settings, PDF compile and export all work without a connection.
- When a new version is available, a banner offers **Update now** or **Later** and never reloads the page while you are editing.
- The heavier parts of the app (editor, LaTeX code editor, PDF viewer, templates) download when first opened and are saved for offline use together with the rest.
- If a page fails to download, ResumeForge shows **This page could not load** with a **Reload** button; your resumes are not affected.

---

## 6. Known Limitations and Known Issues

### Product Design Boundaries
- **No cloud sync or accounts:** Data stays on the device and browser profile where you created it. Move resumes between devices using JSON backup export/import.
- **No AI rewriting or fact generation:** Parsing and templates are 100% deterministic; ResumeForge never invents dates, roles, or metrics.
- **Plaintext local storage and backups:** IndexedDB data and exported JSON backups are not encrypted by ResumeForge.
- **Supported LaTeX scope:** Arbitrary external CTAN packages and shell-escape (`\write18`) commands are disabled for security and offline reliability.

### Current Known Issues (Tracked in `docs/AUDIT_FIX_PLAN.md`)
- **PDF and Word resumes:** Only plain text (`.txt`) can be imported. Open a PDF or Word resume, copy its text and paste it into **Import**. Clearer guidance and drag-and-drop are planned in `RF-215`.
- **Pasted Word and PDF formatting:** Some bullet symbols and tab-separated lines may need correcting in the review screen (`RF-216`).
- **Screen readers:** Automated accessibility checks (axe) pass in light and dark themes, but a manual screen-reader review has not been done.
