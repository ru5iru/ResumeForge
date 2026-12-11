# ResumeForge End-User Guide

ResumeForge is a local-first, offline-capable resume builder and LaTeX PDF compiler that runs completely inside your web browser. You do **not** need developer tools, a LaTeX installation, an account, or an internet connection after initial setup.

---

## 1. Installing ResumeForge

### Desktop App (Recommended — Chrome or Edge)

1. Open ResumeForge in **Google Chrome** or **Microsoft Edge** over HTTPS.
2. Wait a few seconds for the app shell and offline assets to finish caching.
3. Click the **Install** icon in the browser address bar (or open the browser menu and select **Install ResumeForge**).
4. ResumeForge opens in its own standalone desktop window and appears in your Start Menu or Applications launcher.

### Browser Mode (Firefox and Other Supported Browsers)

- Open ResumeForge directly in **Mozilla Firefox** (or Chrome/Edge without installing).
- All editing, local storage, PDF compilation, and export features work in a standard browser tab.
- Desktop PWA installation is optional and is specific to Chromium browsers (Chrome and Edge).

---

## 2. Creating, Importing, and Editing Resumes

### Starting a Resume

- **New blank resume:** From the Dashboard, click **Create Resume**, enter a title, and open the editor.
- **Import existing text:** Click **Import**, then either paste plain resume text or upload a `.txt` file. Need a starting format? Click **Download sample .txt** (`resumeforge-sample-resume.txt`), replace the placeholder details in any local text editor, and upload it back.
- **Review imported content:** ResumeForge parses your text deterministically without inventing or altering facts. Any ambiguous lines are placed in the **Unclassified / Review** area so you can assign, edit, or discard them before committing.

### Editor Modes

ResumeForge supports two editing modes:

1. **Structured Mode (Default):**
   - Edit Contact, Summary, Experience, Education, Skills, Projects, Certifications, and optional sections through guided forms.
   - Choose one of the four built-in ATS-friendly templates (**Classic**, **Modern**, **Professional**, or **Academic**) and adjust typography, margins, and section order.
   - ResumeForge automatically generates clean, escaped LaTeX source from your structured data.

2. **Custom LaTeX Mode:**
   - Switch to the **LaTeX Source** workspace to edit the `.tex` file directly.
   - Once you edit custom LaTeX, ResumeForge enables a **divergence guard** so your manual LaTeX changes are never silently overwritten by structured form edits.
   - You can explicitly **Regenerate from Structured Data** (with confirmation) if you want to discard custom LaTeX edits and return to automatic template generation.

---

## 3. Compiling PDFs and Checking ATS Readability

1. Click **Compile PDF** in the preview pane to compile your resume locally inside your browser using the bundled WebAssembly TeX engine.
2. Use the preview controls to zoom, step through pages, or inspect compiler logs if a custom LaTeX edit contains a syntax error.
3. Open the **ATS Validation** panel to review technical readability checks:
   - Text extractability (no image-only PDFs)
   - Contact details readability
   - Standard section headings
   - Logical reading order and text completeness

> **Important:** ATS checks verify *technical PDF readability* only. ResumeForge never claims or guarantees ATS ranking, recruiter scoring, or hiring outcomes.

---

## 4. Exporting, Backing Up, and Restoring Data

All resumes live locally in your browser's IndexedDB storage — nothing is uploaded to any server. Because browser storage can be cleared if you wipe browser site data or run low on disk space, keep regular local backups:

- **Export PDF (`.pdf`):** Downloads the compiled PDF matching your latest successful compile.
- **Export LaTeX (`.tex`):** Downloads the exact `.tex` source file.
- **Export Single Resume Backup (`.json`):** Exports one resume (plus optional custom source and version history) as a portable JSON file.
- **Export Full Backup (`.json`):** Exports all local resumes, overrides, versions, and preferences from the **Backup & Storage** settings screen.
- **Restore from Backup:** Open **Backup & Storage**, select a ResumeForge `.json` backup file, inspect the **Restore Preview** (counts and conflict summary), choose **Merge** or **Replace**, and confirm.
- **Security Note:** Backup `.json` files are **unencrypted plaintext**. Store them in a private folder or encrypted drive.
- **Delete Local Data:** You can delete individual resumes or clear all local ResumeForge data at any time from **Settings → Storage**.

---

## 5. Working Offline and Updating Safely

1. Visit ResumeForge once while online until the status indicator shows **Offline Ready**.
2. After that, you can disconnect from the internet and continue creating, editing, compiling PDFs, validating readability, and exporting files completely offline.
3. When a new version of ResumeForge is available while you are online, a non-intrusive update banner lets you reload when ready — it will never interrupt an active edit or compile.

---

## 6. Known Limitations

- **No cloud sync or accounts:** Data stays on the device and browser profile where you created it. Move resumes between devices using JSON backup export/import.
- **No AI rewriting or fact generation:** Parsing and templates are 100% deterministic; ResumeForge never invents dates, roles, or metrics.
- **Plaintext local storage and backups:** IndexedDB data and exported JSON backups are not encrypted by ResumeForge.
- **Supported LaTeX scope:** Built-in templates use the approved local TeX package set. Arbitrary external CTAN packages or shell-escape commands are disabled for security and offline reliability.
- **Browser support:** Desktop Chrome and Edge support full PWA install and offline workflows; Firefox supports full browser-mode editing, compiling, and export without desktop PWA install. Mobile phones are not a primary editing target.
