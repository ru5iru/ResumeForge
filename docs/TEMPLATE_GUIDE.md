# Template guide

Built-in designs, all single column and text-first:

| Template | ID | Best for | Typical length | Density | Defaults | Recommended section order |
|---|---|---|---|---|---|---|
| Classic | `classic` | General professional roles and traditional industries | 1–2 pages | Balanced | 11 pt, 18 mm, normal | Summary, Experience, Education, Skills, Projects, Certifications, Achievements, Languages, Publications |
| Modern | `modern` | Product, design, and contemporary tech roles | 1–2 pages | Balanced | 11 pt, 18 mm, normal | Summary, Experience, Skills, Projects, Education, Certifications, Achievements, Languages, Publications |
| Professional | `professional` | Mid-to-senior leadership and experience-forward roles | 1–2 pages | Balanced | 11 pt, 18 mm, normal | Summary, Experience, Projects, Certifications, Skills, Education, Achievements, Languages, Publications |
| Academic | `academic` | Research, faculty, and graduate academic CVs | 2–4 pages | Spacious | 11 pt, 18 mm, normal | Summary, Education, Publications, Experience, Projects, Certifications, Skills, Achievements, Languages |
| Compact | `compact` | Experienced candidates fitting dense history onto one page | 1 page | Compact | 10 pt, 14 mm, compact | Summary, Experience, Skills, Education, Projects, Certifications, Achievements, Languages, Publications |
| Technical | `technical` | Software, data, and infrastructure engineering roles | 1–2 pages | Balanced | 10.5 pt, 16 mm, normal | Summary, Skills, Experience, Projects, Education, Certifications, Achievements, Languages, Publications |
| Entry-level | `entry` | Students, new graduates, and career changers (under 2 years experience) | 1 page | Balanced | 11 pt, 18 mm, normal | Education, Projects, Experience, Skills, Achievements, Certifications, Languages, Summary, Publications |
| Photo header | `photoHeader` | Roles and regions where a headshot is expected | 1–2 pages | Balanced | 10.5 pt, 18 mm, normal | Summary, Experience, Education, Skills, Projects, Certifications, Languages, Achievements, Publications |

- **Compact** (`compact`): left-aligned 16 pt bold header, inline dates separated by a `1em` gap (`\hspace{1em}`, avoiding `\hfill` far-right gaps that Poppler `pdftotext` can misread as a second column), tight lists via core `\setlength`, and `3pt` entry gaps.
- **Technical** (`technical`): bold sans headings, visible profile and project link addresses, and typewriter technology lines (`\texttt`).
- **Entry-level** (`entry`): centred 18 pt small-caps header, grade on the education heading line, and `recommendedMaxPages: 1` (advisory at 2+ pages).
- **Photo header** (`photoHeader`): the only template that draws the optional headshot (round by default, or square), placed beside the name and contact lines at a fixed 80 bp (about 28 mm). The name and contact lines come first in the PDF text order and the photo carries no text. Without a photo it prints the same header without the image. The circular crop is a clip path drawn inside a PDF form object (`\pdfxform`), because `tikz` and `xcolor` are not in the bundled TeX and a bare `\pdfliteral` clip shifts the rest of the page.

These names describe presentation, not mandatory section ordering. All supported content renders in each; user may reorder sections manually or via **Apply recommended section order** (which records a version-history snapshot first and never modifies hidden sections). No photos, skill bars, icon-only contacts, complex tables or essential header/footer content. Use readable embedded fonts and visible text links. A4 default / Letter option; proposed font range 10–12 pt, margins 12–25 mm. Avoid forced shrinking and clipped content; support multiple pages.

Each template version is immutable and contains metadata (id/version, engine, required packages, fonts, supported sections, default settings), source/section renderers, synthetic sample and expected text anchors. Build to one self-contained `.tex` requiring only documented approved standard packages; if custom assets are needed later, provide explicit project export rather than misleading standalone TEX. No arbitrary user-supplied template imports in MVP.

Escape plain text exactly once using a single-pass mapping for backslash, braces, dollar, ampersand, hash, underscore, percent, tilde and caret. Handle line breaks through controlled renderers. Never run a chain of replacements that re-escapes inserted commands. Treat URLs separately: validate scheme, reject control chars and unsafe syntax, encode and render with a vetted TeX URL strategy, verify displayed text and click target. No unvalidated user string in filenames, macro names, optional arguments or preamble. Template output deterministic, no current date injection unless explicit input. Use engine-specific Unicode mapping and test text extraction, not just visual appearance.

## Accent colour palette (RF-275)

An optional `accent` layout setting (`None (black)`, `Navy`, `Slate`, `Forest`, `Burgundy`) tints only the candidate's name and section heading rules using bare `\usepackage{color}` (`rgb` 0..1 floats). Every non-black colour meets WCAG AAA (>= 7:1) contrast against white, default `None (black)` emits zero colour commands, and PDF text extraction is identical across all palette options.

Regression: compile every template using approved engine and independent extractor; compare expected order, accented glyphs, C++/C#/R&D/%, multiple pages, long links, sparse content, hidden sections and A4/Letter. Check logs for missing glyphs/overfull boxes and visually inspect. Mark font or layout checks not assessed when evidence is unavailable.
