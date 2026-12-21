# ADR-0009 — Custom spacing as optional overrides on the spacing presets

- Status: Accepted
- Date: 2026-12-21
- Related task: RF-304 (record: `docs/evidence/RF-304.md`)
- Owner approval: approved by the owner on 2026-12-21 (chat): six-control design minus the heading-to-content gap, global only, per-section spacing deferred to a later task.
- Supersedes: None

## Context and constraints

`layout.spacing` is one of `compact`, `normal`, `relaxed` (`SPACING_MODES` in `src/modules/core/layout.ts`). In `src/modules/templates/layoutPreamble.ts` each mode sets line spread (0.95, 1.05, 1.15), paragraph skip (2, 4, 6 pt) and the gap between entries (`\smallskip`, `\medskip`, `\bigskip`). The gap above section headings is not part of the setting: each template hard-codes `\vspace` values in its own heading formatter (Classic, Modern, Professional, Academic, Compact, Technical, Entry).

Facts that constrain the design:
- `layoutSettingsSchema` is `.strict()`, so any new stored field is a schema change; an older app version would reject it.
- Documents pin `templateVersion`; the registry returns `VERSION_MISMATCH` for a bumped template (ADR-0006). Changing existing output would therefore need a version bump and a migration.
- Output must stay deterministic and ATS-readable; options must never inject raw LaTeX.
- `core/layout.ts` is in the entry chunk, which has about 3.7 kB of headroom (budget 563,200 B).

## Options considered

| Option | Benefit | Cost |
|---|---|---|
| A. Add a fourth `custom` value to `spacing` plus a values object | One visible mode | A mode that is only meaningful with a second field; every consumer of `SpacingMode` must special-case it; a bad combination is representable |
| B. Replace the presets with free numbers only | Simplest model | Loses one-click presets and changes what every stored `compact`/`normal`/`relaxed` means |
| C. Keep the presets and add an optional partial `spacingOverrides` object | Existing documents unchanged; no migration or template bump; a missing value falls back to the preset | The effective value is a merge (preset then override), so there must be one merge function and golden tests |
| D. Per-section overrides | Finest control | Larger schema and UI; deferred by the owner |

## Decision and rationale

Option C. `layout.spacingOverrides` is optional and holds up to five optional numbers:

| Field | Range | Step | Replaces |
|---|---|---|---|
| `lineSpread` | 0.90 to 1.40 | 0.05 | preset line spread |
| `paragraphGapPt` | 0 to 12 | 1 | preset paragraph skip |
| `sectionGapPt` | 0 to 28 | 1 | the per-template `\vspace` above headings |
| `entryGapPt` | 0 to 20 | 1 | `\smallskip`, `\medskip`, `\bigskip` |
| `bulletGapPt` | 0 to 6 | 0.5 | list item separation |

The heading-to-content gap is intentionally not exposed. Overrides are global to the document. Each template manifest may narrow a range, for example Compact.

Rendering rule: a field that is absent leaves today's output untouched (the preset string or the template's own heading `\vspace`); a field that is present emits `\vspace{<n>pt}` or the equivalent number, formatted with a fixed number of decimals. Only validated numbers reach LaTeX, never strings.

## Consequences and mitigations

- No migration and no template version bump: documents without the field render byte-identical LaTeX. A golden test per template guards this.
- Selecting a preset clears the overrides in the form draft and says so in a status message. Nothing is stored until "Save formatting", so leaving the form keeps the stored values and the stored state cannot disagree with the preset that was saved.
- Strict schema: an older app version rejects a backup or document containing `spacingOverrides`. The app only writes the field once a person customizes, so most backups stay compatible. Documented in the user guide and the task record.
- Extreme values can hurt ATS readability or page fit. Ranges are conservative, compile and ATS checks still run, and the Compact manifest narrows its own ranges.
- Entry bundle: the schema and the merge helper should cost a few hundred bytes; the UI lives in the lazy editor chunk. Verified with `node tools/bundle-report.mjs --headroom-only`.
- Rollback: remove the UI; stored overrides keep rendering until the schema field is removed in a later change.

## Verification and revisit criteria

- Unit: bounds, step and type rejection, strict-schema behavior, preset merge, fixed-decimal output, round trip of an old document without the field.
- Golden: byte-identical LaTeX with no overrides on all seven templates; fixtures with extreme overrides stay compilable (template matrix).
- Persistence: backup, restore, version history, duplicate and variant keep the field.
- E2E: change, compile, reload, reset per control and for all, keyboard operation, axe in both themes, 390 px without horizontal overflow.
- Revisit if per-section spacing is requested (Option D), or if the downgrade incompatibility causes real support cases.
