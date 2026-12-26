# ResumeForge End-User Guide

ResumeForge is a local-first resume builder and LaTeX authoring workspace that runs completely inside your web browser. You do **not** need developer tools, a LaTeX installation, or an account to author resumes and export `.tex` or local `.pdf` files.

---

## 1. Using and Installing ResumeForge

### In the browser

- Open ResumeForge in a current desktop or mobile browser. Editing, storage, import, PDF compile and export, ATS checks and backups all run on your device.
- Compiling needs the PDF compiler, **about 125 MB**. Nothing is downloaded until you choose **Download compiler** (on the Dashboard or Settings) or compile your first PDF. It is downloaded again only if the compiler is updated.
- Automated tests run in Chromium (Chrome, Edge). Firefox and Safari have not been verified for the current build.

### Installing as an app

- ResumeForge ships a web app manifest and icons, so browsers such as Chrome and Edge can offer to install it from the address bar or menu. Installation has not been re-tested for the current build.

---

## 2. Creating, Importing, and Editing Resumes

### Starting a Resume

- **New blank resume:** From the Dashboard, click **Create resume** (or open **Create**), enter a title, choose A4 or Letter, and click **Create blank resume**.
- **Import existing text:** Open **Import** in the top navigation, paste plain resume text or upload a `.txt` file. Need a starting format? Click **Download sample .txt** (`resumeforge-sample-resume.txt`), replace the placeholder details in any local text editor, and upload it back.
- **Review imported content:** ResumeForge parses your text deterministically without inventing or altering facts. Ambiguous or unclassified lines are shown in the review screen so you can accept, edit, or discard them before creating the resume.

### Editor Modes

ResumeForge supports two editing modes:

1. **Structured Mode (Default):**
   - Edit Contact, Summary, Experience, Education, Skills, Projects, Certifications, and optional sections through guided forms. Changes are saved automatically a moment after you stop typing, and each section's **Save** button saves immediately. The editor has **Content** and **Design** tabs (and **Preview** on narrow screens).
   - Choose one of the twelve built-in templates (**Classic**, **Modern**, **Professional**, **Academic**, **Compact**, **Technical**, **Entry-level**, **Photo header**, **Photo sidebar**, **Europass-style CV**, **Executive** or **Creative**; the first seven are plain single-column layouts, the safest choice for applicant tracking systems) and adjust typography, margins, section visibility, and section order. Under **Design**, pick a spacing preset and open **Customize spacing** to fine-tune line spacing and the gaps between paragraphs, sections, entries and bullets. A blank box uses the preset, and **Reset** puts a value back. **Extra space below headings** adds room between each heading and its content. Open **Spacing by section** to set the space above one section's heading or between its entries; a blank box uses the document-wide value. Open **Page colours** to choose a page background, text colour and heading colour from the swatches or by typing a hex code. A colour pair with contrast below 4.5:1 cannot be saved, and **Clear colours** returns to black on white. Dark backgrounds print heavily, so keep light pages for submissions. Backups that use custom spacing (including per-section spacing) or colours need this version of ResumeForge or newer to restore.
   - Under **Contact**, the optional **Headshot** box lets you choose a JPEG, PNG or WebP image (up to 10 MB), zoom and move the square crop, add a description for screen readers, pick a circle or square shape, and replace or remove the photo later. The photo is cropped, resized to 400 px and re-saved in your browser, which removes camera and location metadata, and it is stored only inside this resume on this device. It is off by default. Only the **Photo header**, **Photo sidebar** and **Europass-style CV** templates print it; the others leave it out. Many applicant tracking systems ignore photos, so only add one when the job or region expects it. A backup that includes a photo needs this version of ResumeForge or newer to restore.
   - ResumeForge automatically generates clean, escaped LaTeX source from your structured data.

2. **Custom LaTeX Mode:**
   - Choose **Edit custom LaTeX** in the source workspace to change the `.tex` directly.
   - Once you edit custom LaTeX, ResumeForge enables a **divergence guard** so your manual LaTeX changes are never silently overwritten by structured form edits.
   - To go back to template output, choose **Return to generated mode**. **Regenerate into custom** instead replaces your custom source with fresh template output that you can keep editing. Either way, if you have custom work, ResumeForge asks first and saves a copy in **Version history**.

### When something cannot be saved yet

If a section holds input that is not valid (for example an incomplete email address), it is not saved. ResumeForge marks it **Unsaved edits** and asks before you switch sections or leave, so you can fix it or discard it.

---

## 3. Compiling PDFs and Checking ATS Readability

1. Click **Compile PDF** in the preview pane. The PDF is built on your device with BusyTeX (pdfLaTeX + `T1` font encoding + Latin Modern) and has selectable text.
   - **Supported characters (compile and extract cleanly):** Basic Latin, Latin-1 Supplement (Western European and Nordic: `é ñ ü ß ç ø å`), precomposed Latin Extended-A letters (Polish `Ł ą ż`, Czech/Slovak `ř š`, Hungarian `ő ű`, Turkish `ğ İ ı ş`, Romanian cedilla `ţ`), and mapped resume symbols (`€ ± × ÷ – — • … ← → ≤ ≥ ≠ ≈ ∞ © ® ™`).
   - **Composite-accent caveats (compile visually, but extract as split accent + base or fallback glyph in PDF text):** Baltic/Pinyin macrons (`ā ē ī ō ū`), Latvian cedillas (`ģ ķ ņ`), Romanian comma-below letters (`Ș ș Ț ț`, extract as `S, s, T, t,`), Pinyin carons (`ǎ ǐ ǒ ǔ`), and `Đ` (`U+0110`, extracts as `Ð`).
   - **Not supported by the built-in compiler (compile fails or omitted):** Vietnamese horn/stacked-diacritic letters (`ơ ư ễ ạ ị ệ` — the `T5`/`vntex` encoding is not bundled), Pinyin stacked `ü` tones (`ǖ ǘ ǚ ǜ`), and non-Latin scripts (Sinhala, Tamil, Devanagari, Arabic, Hebrew, Cyrillic, Greek, CJK, Hangul). Unsupported characters are flagged before compile and preserved verbatim in **Export .tex** for compiling locally with XeLaTeX or LuaLaTeX.
2. Use the preview controls to zoom and step through pages. Compile problems are listed as diagnostics.
3. Open the **ATS Validation** panel to review technical readability checks:
   - Text extractability (no image-only PDFs)
- Contact details readability
   - Standard section headings
   - Logical reading order and text completeness

> **Important:** ATS checks verify *technical PDF readability* only. ResumeForge never claims or guarantees ATS ranking, recruiter scoring, or hiring outcomes.

---

## 4. Exporting, Backing Up, and Restoring Data

All resumes live locally in your browser's IndexedDB storage — nothing is uploaded to any server. Because browser storage can be cleared if you wipe browser site data or run low on disk space, keep regular local backups:

- **Export PDF (`.pdf`):** Downloads the PDF from your latest successful compile. Compile again after editing.
- **Export LaTeX (`.tex`):** Downloads the exact `.tex` source file.
- **Export Full Backup (`.json`):** Exports all local resumes, overrides, versions, and preferences from the **Settings** screen.
- **Restore from Backup:** Open **Settings**, select a ResumeForge `.json` backup file, inspect the **Restore Preview** (counts and conflict summary), choose **Merge** or **Replace**, and confirm.
- **Security Note:** Backup `.json` files are **unencrypted plaintext**. Store them in a private folder or encrypted drive.
- **Single-resume backup:** Use **Export backup** on a resume card in the Dashboard to download one resume as a `.json` file.
- **Rename, version history and undo:** Rename a resume from the Dashboard or the editor header. **Version history** in the editor lists earlier saved versions with a preview; restoring one first saves a safety copy of what you have now. Removing a role, bullet, link or section shows an **Undo** notice right away. Removals of unsaved drafts can be undone only until you reload the page.
- **Delete Local Data:** You can delete individual resumes from the Dashboard or clear all local ResumeForge data from **Settings**.

---

## 5. Offline Status and Updates

- The status indicator on **Settings** reports **Offline ready** once the app and the PDF compiler are saved on this device. After that, the Dashboard, editor, import, templates, settings, PDF compile and export all work without a connection.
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
- **PDF and Word resumes:** Only plain text (`.txt`) can be imported. Open a PDF or Word resume, copy its text and paste it into **Import**. You can also drop a `.txt` file onto the Import page.
- **Pasted Word and PDF formatting:** Check company and role pairing in the review screen, especially for tab-separated lines (`RF-253`).
- **Screen readers:** Automated accessibility checks (axe) pass in light and dark themes, but a manual screen-reader review has not been done.
- **Templates page:** With several resumes nothing is selected under **Apply template to** and the Use buttons stay disabled until you choose one, so a template cannot land on the wrong resume. With a single resume it is selected for you.
