# ADR-0013 — Correct the gap under headings of list-only sections in place

- Status: Accepted
- Date: 2026-12-27
- Related task: RF-330 (record: `docs/evidence/RF-330.md`); finding F-06 in `docs/qa/QA_REPORT_post_1.0.0.md`
- Owner approval: approved by the owner on 2026-12-27. The question was whether to leave the finding, version the six templates, or add an opt-in setting. The owner answered "fix all resumes".
- Supersedes: None. Makes one documented exception to ADR-0006 rule 4.

## Context and constraints
In sections that are only a bullet list (Languages, Achievements, Publications, custom sections) the gap under the heading was much larger than in other sections. Measured on the sample resume: about 48 px in Modern and Technical, 40 px in Executive, against about 17 px in Skills. Two causes: a list opens with `topsep` plus the template's `parskip`, and headings that end in a forced line break (`\\[..]`) leave an empty line when a list follows.

Fixing it changes the LaTeX that classic, modern, professional, academic, executive and creative produce at default options. ADR-0006 rule 4 asks for a version bump, a frozen old renderer and an "Update template" action for that. ADR-0006 is still marked Proposed.

## Decision
Correct the output in place for every resume. Template versions stay `1.0.0`, the six golden hashes for the full synthetic resume are replaced, and the other golden scenarios do not change. The change is limited to list-only section bodies:
- `renderLatexBulletList` has a `sectionLead` option: small `topsep`, no `partopsep`, `parskip` or `parsep`.
- `closeHeadingBeforeList` turns a heading's trailing `\\[gap]` into `\par` when the body starts with a list.

## Consequences
- Existing resumes get the tighter gap the next time they compile. A stored PDF made earlier is not marked stale, because the version pin is unchanged. It matches the old layout until recompiled.
- The golden-hash test keeps guarding all other output. Its header comment now names this exception.
- Custom LaTeX overrides are unaffected.
- A later redesign that needs the old output must use the ADR-0006 versioning path.

## Alternatives rejected
Leave as is; version the six templates (large, needs the multi-version registry); opt-in setting (new schema field, older apps reject such documents).
