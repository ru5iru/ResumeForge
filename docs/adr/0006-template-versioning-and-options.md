# ADR-0006 — How templates and template options are versioned

- Status: Proposed
- Date: 2026-12-19
- Related task: RF-265 (record: `docs/evidence/RF-265.md`; plan: `docs/IMPROVEMENT_PLAN.md`, section 5.5 and task RF-265)
- Owner approval: pending. This is a proposal. AGENTS.md requires owner approval for architecture changes, and no code depends on it until it is approved.
- Supersedes: None

## Context and constraints

Phase 23 adds templates and template options. The four current templates (`classic`, `modern`, `professional`, `academic`) are all at version `1.0.0` (`DEFAULT_TEMPLATE_VERSION` in `src/modules/core/layout.ts`). Facts established by reading the code:

- Each document stores `layout.templateId` and `layout.templateVersion`. `layoutSettingsSchema` is `.strict()`, so an unknown field is rejected.
- The registry (`src/modules/templates/templateRegistry.ts`) holds one definition per id. `get(id, pinnedVersion)` returns `VERSION_MISMATCH` when the pin differs from the registered version, and `render(document)` passes the document's own pin (`templateRegistry.test.ts` asserts the code).
- `EditorSourceWorkspace.tsx` turns a failed render into an error message and generates no source.
- Compiled PDFs record `templateId` and `templateVersion`, and `artifacts.ts` treats an artifact as current only when both match, so a version change correctly invalidates stored PDFs.
- Nothing in the app changes a document's pin. No migration re-pins it.
- The four templates share one body renderer (`sharedBodyRenderer.ts`), so one shared change can alter all of them.

Consequence, from the code and not tested end to end: if any template were bumped to `1.1.0` today, every stored document pinned to `1.0.0` would stop rendering and show an error, until someone re-pinned it by hand.

Constraints: no backend; stored documents must keep working; output must stay ATS-readable and deterministic; options must never inject raw LaTeX; only fonts and packages in the staged BusyTeX bundle are allowed; the entry bundle has 1,535 B of headroom (`docs/PERFORMANCE_BUDGETS.md`), and templates live in a lazy chunk so they cost nothing there.

## Options considered

| Option | Benefit | Cost |
|---|---|---|
| A. Re-pin every document to the newest version when it loads | Simple registry (one definition per id). | The LaTeX of a finished resume changes without the person asking; hand-checked layouts and custom-source divergence checks are disturbed; cached PDFs are invalidated silently. |
| B. Keep every released version renderable; update only when the person chooses | Stored resumes never change on their own; matches how `templateVersion` already works. | The registry must hold several definitions per id; old render code must be kept and tested. |
| C. Never change a released template; every redesign is a new id | No registry change. | Template list grows with near-duplicates; bug fixes can never reach existing documents. |
| D. Drop the pin check | Nothing breaks on a bump. | Output silently changes; the "same version, same output" guarantee that the artifact check relies on is lost. |

## Decision and rationale

Adopt B, with a narrow definition of when a version changes, so that it is rarely needed.

1. **What `templateVersion` means.** It names the exact LaTeX a template produces for a document at default options. It changes only when that output changes for existing documents. Adding an option, a layout hook, a template, or refactoring does not change it. Use a minor bump for a small visible adjustment and a major bump for a redesign.
2. **Options are optional layout fields with defaults.** Each option is a closed enumeration or a bounded number in `layoutSettingsSchema` with a `.default(...)` that reproduces today's output, and is mapped to allow-listed LaTeX. Raw LaTeX is never accepted. A template that does not support an option ignores it, and the options manifest (RF-276) tells the Design panel which to show. Options do not touch `templateVersion`.
3. **Default options must produce byte-identical LaTeX.** A golden-hash test stores the SHA-256 of the generated LaTeX for each template, fixture and default options. A change that alters a hash must either be reverted or ship with a version bump (rule 4). The test is added with RF-266 and is the guard for every later task.
4. **An output change at default options needs three things:** a bump of that template's `version`; the previous definition kept as a frozen module, with the registry keyed by id and version so `get(id, version)` returns the exact definition a document is pinned to; and a CHANGELOG entry that says what changed. New documents and template switches use the newest version. A document is moved to a newer version only when the person chooses an "Update template" action, which first saves a version-history snapshot as RF-246 does. The current and previous major per id are retained; retiring older ones needs owner approval and a migration note.
5. **Build the multi-version registry only for the first real bump.** Every task from RF-266 to RF-276 keeps default output byte-identical, so none needs it. Doing it earlier would be speculative.
6. **A pin the registry cannot satisfy** (unknown id, or a version this build does not have, for example from a backup made by a newer app) shows the existing plain-language error and offers a switch to the default template. That action is a follow-up and interacts with ADR 0007 (schema growth).
7. **A new `templateId` touches these files** (verified against the repository on 2026-12-19). Each step is listed because forgetting one has either failed a type check or left a template without a thumbnail:
   - `src/modules/core/layout.ts`: add to `TEMPLATE_IDS`.
   - `src/modules/templates/<id>Template.ts` (new): metadata with `version: '1.0.0'` and `render`.
   - `src/modules/templates/defaultRegistry.ts`: add to `BUILTIN_TEMPLATES`.
   - `src/components/templates/templateGalleryModel.ts`: add to `SYNTHETIC_TEMPLATE_PREVIEWS`.
   - `tools/generate-template-previews.mjs` (line 31, its own `TEMPLATE_IDS`), then regenerate `public/template-previews/<id>.png` and `manifest.json`; the total stays under `maxTemplatePreviewsTotalBytes` (98,304 B; the four existing PNGs use 64,800 B).
   - `src/components/templates/TemplateGallery.test.tsx` (line 76 expects 4 previews).
   - `tests/pdf-interop-poppler.test.mjs` (line 63 lists the ids).
   - `src/modules/validation/dateAndLengthRule.ts` (line 106) if the template has a different expected length, as `academic` does.
   - Picked up automatically through `BUILTIN_TEMPLATES`, but with "4" in their titles: `templateRegressionMatrix.test.ts`, `overflowHandling.test.ts`, `src/modules/validation/pdfInteroperability.test.ts`.
   - Docs: a row each in `docs/TEMPLATE_GUIDE.md` and `docs/ATS_VALIDATION.md`.
   RF-266 aims to make most of this one registration plus a thumbnail.

Why B over the others: it is the only option that keeps both promises, that a finished resume does not change by itself and that `templateVersion` stays a reliable cache key. A is the cheapest but breaks the first. C and D give up one of them.

## Consequences and mitigations

- Positive: stored documents stay valid; options can grow without migrations (`layout` is not an indexed Dexie field); template work is guarded by golden hashes.
- Negative: from the first bump, old render code must be kept and tested, which adds code to the lazy editor chunk (not the entry). Mitigation: retain only the current and previous major.
- Negative: because `layoutSettingsSchema` is strict, an older app rejects a backup that contains a new option or id. This ADR does not solve it; ADR 0007 (RF-277) must, for example by tolerating unknown layout keys on restore with a warning.
- Security: options are enumerations mapped to fixed LaTeX, so no option adds an injection path. Template text still goes through `escapeLatex.ts`.
- Rollback: reverting an option removes a field with a default; stored documents that already carry it would fail the strict schema, so a field is removed only together with the ADR 0007 rule.
- Licensing and bundle: no new dependency, package or font.

## Verification and revisit criteria

- Golden hashes (RF-266) fail when default output changes without a bump; the registry test keeps asserting `VERSION_MISMATCH`; a multi-version registry task must add a test that two versions of one id both render and that a pinned document renders its own version.
- Revisit if: a bump is needed sooner than expected; the retained-version count becomes a maintenance burden; a person-facing "Update template" flow proves confusing; or ADR 0007 changes how unknown layout fields are handled.
