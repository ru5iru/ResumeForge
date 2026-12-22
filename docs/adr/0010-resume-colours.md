# ADR-0010 — Optional resume colours with enforced contrast

- Status: Accepted
- Date: 2026-12-22
- Related task: RF-307 (record: `docs/evidence/RF-307.md`)
- Owner approval: approved by the owner on 2026-12-22 (chat): curated palettes plus custom hex; saving blocked when contrast is below WCAG AA 4.5:1; controls for page background, body text and heading colour.
- Supersedes: None

## Context and constraints

Resumes render black text on white paper. `layout.accent` (`none`, `navy`, `slate`, `forest`, `burgundy`) colours the candidate name and rules through `\usepackage{color}` and `\definecolor{rfaccent}` (RF-275, RF-268). The owner wants background, body text and heading colour selectors.

- The layout schema is strict; a new stored field needs an ADR (as for ADR-0009).
- Only validated values may reach LaTeX; no text or colour names from user input.
- Documents without the new field must render byte-identical LaTeX (template version pinning, ADR-0006).
- ATS and legibility: a coloured page must stay readable on screen and in print, and extracted text must not change.
- BusyTeX texlive-basic ships the `color` package, which provides `\pagecolor`, `\color`, `\textcolor` and `\definecolor`; no new package is needed.

## Options considered

| Option | Benefit | Cost |
|---|---|---|
| A. Optional `layout.colors` with three hex fields and a contrast rule at the schema | One place for the rule; backup restore and the form reject the same pairs | Needs a cross-field refine on the layout schema |
| B. Palette ids only (like `accent`) | Always safe | No custom colours, which the owner asked for |
| C. Free colour values with a warning | Maximum freedom | Illegible resumes can be saved and exported |

## Decision and rationale

Option A.

`layout.colors` is optional and holds up to three optional values, each a six-digit uppercase hex string (`#RRGGBB`, regex `^#[0-9A-F]{6}$`):

| Field | Effect | Default when absent |
|---|---|---|
| `background` | `\pagecolor` | white (`#FFFFFF`) |
| `text` | `\color` for body text | black (`#000000`) |
| `heading` | section heading text | the effective text colour |

Contrast rules (WCAG 2.1 relative luminance), enforced by the schema so the form, restore and the renderer agree:
1. effective text against effective background must be at least 4.5:1;
2. effective heading against effective background must be at least 4.5:1;
3. when `background` is set and `accent` is not `none`, the accent colour against the background must be at least 3:1 (the accent is used for the large name and for rules only).

Rendering: the preamble adds `\usepackage{color}` once (already present for accents), `\definecolor{rfbackground|rftext|rfheading}{rgb}{r,g,b}` with three-decimal floats (same formatting as `rfaccent`), `\pagecolor{rfbackground}` and `\color{rftext}` only for fields that are set. Headings are wrapped in `\textcolor{rfheading}{...}` through each template's heading formatter. Nothing is emitted when `colors` is absent or empty.

Curated palettes in the UI (swatches, not stored ids): backgrounds White, Warm paper `#FAF7F0`, Light grey `#F2F2F2`, Soft blue `#EEF4F8`, Charcoal `#20242A`, Midnight `#14213D`; text and heading Black, Charcoal `#222222`, Navy `#14365D`, Forest `#1B4332`, Burgundy `#5C1A2A`, White `#FFFFFF`, Off-white `#F5F5F5`. A custom hex field accepts any six-digit hex, normalised to uppercase. Swatches are only suggestions; the stored value is always the hex string.

## Consequences and mitigations

- No migration and no template version bump: no field means no change in output. A golden comparison guards it.
- Dark backgrounds print heavily and may drive up ink cost. The form says so next to the background control, and "Clear colours" restores the default look.
- Strict schema: an older app version rejects documents and backups that contain `colors` (same as ADR-0009); documented in DATA_MODEL and the user guide.
- Text extraction is unaffected because colour does not change glyphs; a real compile and extraction test checks it.
- Template switching keeps colours; the contrast rule is independent of the template. Switching the accent to one that fails rule 3 is blocked by the same schema message.
- Rollback: remove the UI; stored colours keep rendering until the schema field is removed in a later change.

## Verification and revisit criteria

- Unit: hex regex (case, length, named colours, injection strings), contrast function against known pairs, each rule's boundary, absent field leaves the schema output unchanged.
- Golden: byte-identical output with no `colors`, all seven templates and presets.
- Real compile on every template with a dark background and light text, and a custom light pair; PDF text extraction unchanged.
- Persistence: backup, restore, versions, duplicate, and explicit clearing through the shallow layout merge (see ADR-0009).
- E2E: swatch and hex entry, contrast error blocks saving, keyboard operation, axe in both themes, 390 px without overflow.
- Revisit if per-section colours or a print-safe toggle are requested.
