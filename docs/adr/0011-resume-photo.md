# ADR-0011 — Optional resume headshot, processed in the browser and stored in the resume

- Status: Accepted
- Date: 2026-12-23
- Related tasks: RF-312 (record: `docs/evidence/RF-312.md`), implemented by RF-313 to RF-318
- Owner approval: approved by the owner on 2026-12-23 (chat): photo and sidebar, header and Europass-style CV templates; crop and resize in the browser with metadata stripped; stored inside the resume; an ATS note while a photo is on.
- Supersedes: None

## Context and constraints

ResumeForge has no image support. The owner wants CV templates with a headshot. Constraints that shaped the decision:

- Local-first: the photo never leaves the device; no network fetch of images.
- Only validated data may reach LaTeX; no user-controlled file names or paths.
- The schemas are strict, so a new stored field needs an ADR (as for ADR-0009 and ADR-0010). Documents without the field must render byte-identical LaTeX (template version pinning, ADR-0006).
- The bundled compiler (texlive-basic, pdfTeX) must be able to embed the image. Spike results, measured on the real worker on 2026-12-23: a JPEG passed as a binary entry in the compile `files` list is embedded (400 px, 17 kB source: PDF 28.9 kB; 1200 px, 73 kB source: PDF 84.1 kB); total time 2.3 to 3.3 s including worker start, no slower than a text-only compile; `graphicx`, `graphics` and `pdftex.def` are present; `tikz.sty` and `xcolor` are not present, so templates may not use them; a circular crop works with the pdfTeX primitive `\pdfliteral` (clip path) and was checked by rendering the PDF.
- ATS and bias: photos are discouraged for many US and UK applications and are a different kind of content from text.

## Options considered

| Option | Benefit | Cost |
|---|---|---|
| A. Optional `photo` object in the resume document, processed to a small JPEG in the browser | Backups, duplicates, variants and version history carry it with no new store; small and safe | Backups grow by about 20 to 60 kB; strict-schema downgrade incompatibility |
| B. Separate IndexedDB store with a reference id | Resume JSON stays small | New store, linking, orphan cleanup and a larger backup format change |
| C. Use the uploaded file as is | Simple | Keeps location and camera metadata, large files, many formats to validate |

## Decision and rationale

Option A with browser-side processing.

`photo` is an optional top-level field of the resume document: `{ jpegBase64: string, widthPx: number, heightPx: number, altText?: string }`.
- JPEG only. `widthPx` equals `heightPx`, between 200 and 800 (the editor produces 400). Decoded size at most 150,000 bytes; the schema checks the JPEG start-of-image bytes after decoding the base64; `altText` is at most 120 characters and is used only for the on-screen preview.
- Style lives in the layout: `layout.photoShape` is optional, `circle` or `square`, default `circle`. Templates declare `supportsPhoto` in their manifest; templates that do not support a photo ignore the field and the form says so.
- Processing (RF-313): decode the chosen file with the browser (`createImageBitmap`), crop to a square from the user's selection, scale to 400 px, re-encode as JPEG at quality 0.85 on a canvas. Re-encoding drops EXIF and other metadata; the original bytes are never stored. Inputs are limited to 10 MB and to JPEG, PNG and WebP.
- Compiler (RF-315): the render result may list binary assets. The adapter writes them next to `main.tex` as the fixed name `photo.jpg` in the `files` array; the LaTeX refers only to that name. Source-size limits stay, with a separate asset limit of 150,000 bytes. Cancellation and timeouts are unchanged.
- LaTeX: `\usepackage{graphicx}` only when a photo is present and the template supports it; a circular crop uses `\pdfliteral` clipping; no tikz, no xcolor, no shell escape.
- Off by default. While a photo is set the Design form and the ATS check show a short note that a photo can reduce ATS compatibility and is often left out of US and UK applications; the check never blocks export.

## Consequences and mitigations

- No migration and no existing template version bump: no photo means no change in output, and existing templates ignore the field. New templates have their own ids and versions.
- Strict schema: an older app version rejects documents and backups that contain `photo` or `layout.photoShape` (same as ADR-0009 and ADR-0010); documented in DATA_MODEL and the user guide.
- Backup and storage size: at most about 200 kB of base64 per resume; the import size limits are re-checked in RF-313.
- Privacy: metadata is removed by re-encoding; the photo stays in IndexedDB and in backups the user exports (backups are plaintext, as documented).
- Text extraction: an image adds no text; reading order and page breaks are checked per template in the template tasks.
- Rollback: remove the UI; stored photos stay valid until the field is removed in a later change.

## Verification and revisit criteria

- Spike (done in RF-312): real worker, JPEG through `files`, image present in the PDF, circle clip checked by rendering.
- Unit: schema limits (type, square, bounds, JPEG signature, size, alt text), processing output has no EXIF, absent field leaves output unchanged.
- Golden: byte-identical output without a photo for all existing templates.
- Persistence: backup, restore, duplicate, variants, version history, explicit removal through the shallow update merge.
- Real compile of each photo template with and without a photo; extracted text order checked.
- Revisit if PNG with transparency, several images or a company logo are requested, or if a second compiler bundle with tikz becomes available.
