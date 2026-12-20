# Template guide

Built-in designs, all single column and text-first:
- **Classic** (`classic`): restrained traditional serif header and horizontal section rules (defaults: 11 pt, 18 mm margins, normal spacing).
- **Modern** (`modern`): left-aligned sans-serif typography with crisp full-width rules (defaults: 11 pt, 18 mm margins, normal spacing).
- **Professional** (`professional`): executive experience-forward hierarchy with double header rules and small-caps headings (defaults: 11 pt, 18 mm margins, normal spacing).
- **Academic** (`academic`): degree-first education and numbered publications list, recommended up to 4 pages (defaults: 11 pt, 18 mm margins, normal spacing).
- **Compact** (`compact`): dense one-page layout with left-aligned 16 pt bold header, inline dates separated by a `1em` gap (`\hspace{1em}`, avoiding `\hfill` far-right gaps that Poppler `pdftotext` can misread as a second column), tight lists via core `\setlength`, and `3pt` entry gaps (defaults: 10 pt, 14 mm margins, compact spacing).
- **Technical** (`technical`): skills-first engineering layout with bold sans headings, visible profile and project link addresses, and typewriter technology lines (`\texttt`) (defaults: 10.5 pt, 16 mm margins, normal spacing).
- **Entry-level** (`entry`): education- and projects-forward layout for students and new graduates with centred 18 pt small-caps header, grade on the education heading line, and `recommendedMaxPages: 1` (defaults: 11 pt, 18 mm margins, normal spacing).

These names describe presentation, not mandatory section ordering. All supported content renders in each; user may reorder sections. No photos, skill bars, icon-only contacts, complex tables or essential header/footer content. Use readable embedded fonts and visible text links. A4 default / Letter option; proposed font range 10–12 pt, margins 12–25 mm. Avoid forced shrinking and clipped content; support multiple pages.

Each template version is immutable and contains metadata (id/version, engine, required packages, fonts, supported sections, default settings), source/section renderers, synthetic sample and expected text anchors. Build to one self-contained `.tex` requiring only documented approved standard packages; if custom assets are needed later, provide explicit project export rather than misleading standalone TEX. No arbitrary user-supplied template imports in MVP.

Escape plain text exactly once using a single-pass mapping for backslash, braces, dollar, ampersand, hash, underscore, percent, tilde and caret. Handle line breaks through controlled renderers. Never run a chain of replacements that re-escapes inserted commands. Treat URLs separately: validate scheme, reject control chars and unsafe syntax, encode and render with a vetted TeX URL strategy, verify displayed text and click target. No unvalidated user string in filenames, macro names, optional arguments or preamble. Template output deterministic, no current date injection unless explicit input. Use engine-specific Unicode mapping and test text extraction, not just visual appearance.

Regression: compile every template using approved engine and independent extractor; compare expected order, accented glyphs, C++/C#/R&D/%, multiple pages, long links, sparse content, hidden sections and A4/Letter. Check logs for missing glyphs/overfull boxes and visually inspect. Mark font or layout checks not assessed when evidence is unavailable.
