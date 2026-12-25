# ATS technical validation

Do not advertise a universal ATS score, guaranteed parsing or hiring rank. This is a deterministic report about technical readability. Every rule returns `pass`, `warning`, `fail` or `not_assessed`, plus ID, rule version, evidence, explanation and remediation. No arbitrary weighted score required.

| ID | Rule | Failure/warning behavior |
|---|---|---|
| ATS-01 | Valid PDF | fail if malformed/unreadable |
| ATS-02 | Extractable text | fail on no text or missing substantial expected content |
| ATS-03 | Completeness | expected visible anchors/bullets missing; warning if matching uncertain |
| ATS-04 | Reading order | ordered anchors across pages; flag inversion, explain extractor limitations |
| ATS-05 | Contact | supplied contact absent from text fails; missing optional input warns |
| ATS-06 | Headings | unusual or missing expected headings; warn on custom heading |
| ATS-07 | Duplicate text | unexpected repetitions warn; legitimate repetitions allowed |
| ATS-08 | Layout | geometry hints for columns/overlap; uncertain result not assessed |
| ATS-09 | Fonts | mapping/glyph evidence; embedding not assessed without reliable inspector |
| ATS-10 | Dates/length | warn inconsistent dates/dense layout; page count descriptive (`recommendedMaxPages` read from template metadata: 1 for Entry-level, 2 for Classic/Modern/Professional/Compact/Technical, 4 for Academic), no mandatory one-page rule |

Built-in templates (`classic`, `modern`, `professional`, `academic`, `compact`, `technical`, `entry`, `photoHeader`, `photoSidebar`, `europassStyle`, `executive`, `creative`) are all verified for single-column top-to-bottom reading order; inline-dated headings (`compact`) use a fixed `1em` gap (`\hspace{1em}`) rather than `\hfill` so company/location and date tokens neither merge nor trigger Poppler `pdftotext` multi-column reordering, `photoSidebar` is two-column by design: the sidebar is stamped onto page 1 at shipout, after the flowing text, so extraction reads name, contact and main sections first (checked on a real compile), but a real applicant tracking system may still treat columns differently, so the template is labelled as two-column; `photoHeader` keeps the name and contact lines ahead of everything else and the photo adds no extractable text (checked on a real compile), `technical` prints visible URLs and `\texttt` technology lines as plain extractable text, and `entry` surfaces the advisory page-length warning at 2+ pages.

PDF.js text items include positions and extraction order; compare expected anchors after Unicode NFC and whitespace normalization, preserving meaningful punctuation. Do not sort every page by position and then claim natural reading order; inspect native extraction sequence and geometry separately. Handle line wraps and hyphenation cautiously. Record missing/ambiguous matches. In custom mode, compare to canonical expected content with explicit divergence caveat; user may intentionally remove facts. Reports keyed to PDF hash, expected revision and rule version. Stale reports marked stale. Fixture tests include image-only, missing text, repeated legitimate content, shuffled order, Unicode and multi-page cases. Use Poppler extraction as independent cross-check, never as browser runtime dependency.
