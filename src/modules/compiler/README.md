# Compiler module

The proposed provider contract is in `contract.ts`. The actual browser compiler is intentionally not implemented.

## Extra files for a compile (RF-315)

A compile may carry one binary file next to `main.tex`: the resume headshot as `photo.jpg` (ADR-0011). See `compileAssets.ts`.

- `buildCompileAssets(photo, source)` attaches the photo only when the document has one and the source contains `\includegraphics{photo.jpg}` (options allowed). Everything else compiles with `main.tex` alone, exactly as before.
- `validateCompileAssets` enforces the allow-list (`photo.jpg` only), at most one file, at most 150,000 bytes, and a JPEG signature. The adapter and the preview compiler both reject bad assets before a worker sees them (`ASSET_*` codes).
- `buildWorkerFiles` produces the worker `files` list; the coordinator mixes asset bytes into the source hash when assets exist, so a changed photo never reuses a cached artifact.
- No shell escape, `\input` of other files, tikz or xcolor is involved; the existing source checks still apply.
