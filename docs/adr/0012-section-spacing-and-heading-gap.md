# ADR-0012 — Per-section spacing and a heading gap, as optional layout fields

- Status: Accepted
- Date: 2026-12-25
- Related task: RF-321 (record: `docs/evidence/RF-321.md`)
- Owner approval: approved by the owner on 2026-12-25 (chat: "approved, continue the developments") after the proposal to build on ADR-0009 with per-section overrides and a heading gap. ADR-0009 had deferred both.
- Supersedes: None. Extends ADR-0009.

## Context and constraints

ADR-0009 added an optional, global `layout.spacingOverrides` (five bounded numbers). It left out the gap between a section heading and its content, and it applies to every section alike. People asked to tighten one long section (for example Experience) or to loosen a short one without changing the rest.

Constraints carried over:
- `layoutSettingsSchema` is `.strict()`: any new stored field is a schema change that older app versions reject.
- Documents pin `templateVersion` (ADR-0006), so existing output must not change; documents without the new fields must render byte-identical LaTeX on every template.
- Only validated numbers may reach LaTeX, never strings.
- `core/layout.ts` is in the entry chunk (headroom about 18 kB of 563,200 B); the form is in the lazy editor chunk.

## Options considered

| Option | Benefit | Cost |
|---|---|---|
| A. Add `sectionSpacing` and `headingGapPt` as new optional fields | No migration, no template bump, old documents unchanged | Strict-schema downgrade incompatibility only once used; a three-level merge (section, global, template default) needs one resolver and golden tests |
| B. Put the per-section values inside `spacingOverrides` | One object | Mixes a flat record of numbers with a nested record; every consumer of `SpacingOverrides` (form, bounds, count) would special-case it |
| C. Per-section values for all five controls | Most control | Large form (up to 50 inputs) and a larger schema; line spread and paragraph gap are document-wide typography, not section choices |
| D. Heading gap as a replacement for each template's own heading spacing | Exact control | Each template builds its heading spacing differently (`\\[0.3em]`, `\vspace`, a rule); replacing it needs per-template code and risks different results |

## Decision and rationale

Option A with a deliberately small surface.

1. `layout.spacingOverrides.headingGapPt` (new key in the existing object): 0 to 12 pt, step 1. It is the **extra** space inserted between a section heading and its content, on top of what the template already adds. Absent means no extra space, so output is unchanged. Extra-only avoids Option D's per-template replacement and cannot make a heading overlap its content.
2. `layout.sectionSpacing` (new, optional): a record from section key (standard keys and `custom:<id>`) to a strict object with two optional numbers: `gapAbovePt` (0 to 40, step 1) replaces the space above that section's heading, and `entryGapPt` (0 to 20, step 1) replaces the space between entries inside that section. At most 20 entries; unknown keys inside an entry are rejected.
3. Resolution order, one function per value: per-section value, else the global override (ADR-0009), else the preset or template default. An absent field changes nothing.
4. Per-section line spread, paragraph gap and bullet gap are not offered (document-wide typography). A section key that no longer exists is ignored by rendering and dropped on the next save.
5. Rendering: `\vspace{<n>pt}` from a fixed-decimal number, as in ADR-0009. The heading gap is emitted once, centrally, by `renderLatexSections`, so every template (and both columns of the Photo sidebar) behaves the same; templates whose heading shares a line with the content (Europass-style rows) opt out.
6. Each template manifest may narrow ranges, as in ADR-0009 (`spacingLimits` gains `headingGapPt`).

## Consequences and mitigations

- No migration or template version bump. A golden test per template asserts byte-identical LaTeX when neither field is present; the existing frozen hashes stay unchanged.
- Strict schema: an older app version rejects a document or backup containing `sectionSpacing` or `spacingOverrides.headingGapPt`. The app writes them only once a person customizes. Documented in the user guide and `docs/DATA_MODEL.md`.
- Selecting a preset still clears the global overrides in the draft with a message; per-section values are cleared by their own reset, so a preset change does not silently discard them. They are cleared with "Reset all spacing".
- Extreme values can hurt page fit or ATS readability; ranges are conservative, and compile and ATS checks still run.
- Entry bundle: schema plus resolver cost a few hundred bytes; the UI is in the lazy editor chunk. Verified with `node tools/bundle-report.mjs --headroom-only`.
- Rollback: remove the UI; stored values keep rendering until the schema fields are removed in a later change.

## Verification and revisit criteria

- Unit: bounds, steps, strict objects, key validation and the 20-entry cap; resolver order; byte-identical output without the fields on all templates; extreme values still compile (matrix).
- Persistence: save, reload, backup, restore, duplicate and variant keep the fields.
- E2E: set a per-section gap and the heading gap, compile, reload; reset per control and for all; keyboard operation; axe in both themes; 390 px without horizontal overflow.
- Revisit if people ask for per-section line spread or bullet gap, or if the downgrade incompatibility causes real support cases.
