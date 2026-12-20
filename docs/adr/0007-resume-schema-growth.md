# ADR-0007 — How the resume schema grows

- Status: Proposed
- Date: 2026-12-20
- Related task: RF-277 (record: `docs/evidence/RF-277.md`; plan: `docs/IMPROVEMENT_PLAN.md`, tasks RF-277, RF-278, RF-279)
- Owner approval: pending. This is a proposal. `AGENTS.md` requires owner approval for architecture changes, and neither `RF-278` nor `RF-279` starts until the owner approves this ADR.
- Supersedes: None

## Context and constraints

Phase 23 adds two schema-extending features to `ResumeDocument`:
1. **RF-278 (Volunteering and leadership section):** adds a new standard section key `'volunteer'` and structured `volunteer: VolunteerEntry[]` array.
2. **RF-279 (Light resume variants):** adds optional `variantOf?: EntityId` and `variantLabel?: string` fields to `ResumeDocument`.

Facts established by reading the current code:
- `src/modules/core/resume.ts` pins `RESUME_SCHEMA_VERSION = 1` with `resumeDocumentSchema = z.object({ ... }).strict().superRefine(...)`.
- `resumeDocumentSchema.superRefine` enforces that **every key in `STANDARD_SECTION_KEYS`** (currently 9 keys) and every `custom:<uuid>` key appears **exactly once** in `doc.sectionOrder`. Simply appending `'volunteer'` to `STANDARD_SECTION_KEYS` would immediately cause `parseResumeDocument()` and `backupEnvelopeSchema.parse()` to **reject every stored v1 resume and every existing v1 backup** with `Missing registered section key in sectionOrder: volunteer`.
- `src/modules/storage/migrations.ts` uses `DB_SCHEMA_VERSION = 1` and `STORAGE_MIGRATIONS` with an ordered, strictly increasing Dexie version registry (`applyStorageMigrations`).
- `src/modules/backup/backupEnvelope.ts` pins `BACKUP_SCHEMA_VERSION = 1` (`BACKUP_ENVELOPE_FORMAT = 'resumeforge-backup'`), validates every resume via `resumeDocumentSchema`, and rejects unknown keys (`.strict()`) and unknown schema versions via `backupParser.ts` without touching IndexedDB.

Constraints: browser-first local-only PWA, zero backend migrations, zero silent data loss, deterministic parsing, and strict entry-bundle headroom (`~7.8 kB` remaining).

## Decision

Adopt an **in-place, additive-first schema evolution policy** keeping `RESUME_SCHEMA_VERSION = 1` and `BACKUP_SCHEMA_VERSION = 1` for backward-compatible additions while using a deterministic Zod pre-normalization pass + Dexie v2 data backfill:

### 1. Additive optional/defaulted fields (`RF-279` and future scalar fields)
- Add optional fields (`variantOf: entityIdSchema.optional()`, `variantLabel: z.string().max(120).optional()`) directly to `resumeDocumentSchema` while keeping `.strict()` active.
- Existing stored v1 documents and v1 backups omit these keys and parse unchanged with `undefined`.
- `variantOf` is a soft reference: deleting a parent or restoring a variant without its parent clears `variantOf` (leaving a standalone resume) rather than failing validation.

### 2. Adding a standard section key (`RF-278`: `'volunteer'`)
- Add `'volunteer'` to `STANDARD_SECTION_KEYS` and `volunteer: volunteerSectionSchema.default([])` to `resumeDocumentSchema`.
- Wrap `resumeDocumentSchema` input normalization (in `parseResumeDocument` and a shared `normalizeResumeDocumentInput` helper used by `z.preprocess` on `resumeDocumentSchema`) so that any valid v1 object missing a newly introduced standard section key (specifically `'volunteer'`):
  1. Appends `'volunteer'` to the end of `sectionOrder`.
  2. Leaves `volunteer` defaulted to `[]`.
  3. Appends `'volunteer'` to `hiddenSections` when `volunteer` is empty and `'volunteer'` was not previously present, so existing resumes render **byte-identically** until the user adds volunteering content or unhides the section.
- `resumeDocumentSchema` keeps `.strict()` on top-level keys so typos and hostile unknown fields are still rejected.

### 3. Dexie storage migration (`src/modules/storage/migrations.ts`)
- Bump `DB_SCHEMA_VERSION` from `1` to `2` in `RF-278`.
- Append a v2 `StorageMigrationStep` to `STORAGE_MIGRATIONS` keeping identical store indexes (`DB_STORE_SCHEMAS`) and running an idempotent `upgrade(tx)` over `resumes` and `versions` snapshots that backfills `volunteer: []`, appends `'volunteer'` to `sectionOrder` if missing, and appends `'volunteer'` to `hiddenSections` when empty.
- No Dexie version bump is required for `RF-279` because `variantOf` and `variantLabel` are optional non-indexed fields on `resumes` (Dashboard grouping reads the in-memory list already loaded by `resumeRepository.list()`).

### 4. Backup compatibility and older-app behavior
- **Newer app reading an older backup:** `backupParser.ts` runs `resumeDocumentSchema` (which applies `normalizeResumeDocumentInput`), so all existing v1 backups restore cleanly with `'volunteer'` appended and hidden when empty, and with `variantOf`/`variantLabel` omitted.
- **Older app reading a newer backup:** an older deployed build of ResumeForge (before `RF-278`/`RF-279`) has `.strict()` on `resumeDocumentSchema` and does not recognize `volunteer`, `variantOf`, or `variantLabel`. When an older app imports a newer backup, `backupParser.ts` fails validation atomically before any IndexedDB write, preserving local data and surfacing an error listing the unrecognized field(s) so the user knows to update the app.
- **When to bump `RESUME_SCHEMA_VERSION` / `BACKUP_SCHEMA_VERSION` to `2`:** reserve a major schema version bump strictly for **breaking** changes (removing/renaming required fields or changing field types) where silent default normalization is impossible.

## Exact change inventory for RF-278 and RF-279

| Layer | RF-278 (`volunteer` section) | RF-279 (`variantOf` / `variantLabel`) |
|---|---|---|
| **Zod (`src/modules/core/`)** | Add `volunteer.ts` (`VolunteerEntry`, `volunteerSectionSchema`); add `'volunteer'` to `STANDARD_SECTION_KEYS`; add `volunteer: volunteerSectionSchema.default([])` + `normalizeResumeDocumentInput` in `resume.ts` | Add `variantOf: entityIdSchema.optional()` and `variantLabel` (max 120 chars, no control chars) to `resumeDocumentSchema` in `resume.ts` |
| **Dexie (`src/modules/storage/migrations.ts`)** | Bump `DB_SCHEMA_VERSION = 2`; add v2 `StorageMigrationStep` backfilling `volunteer: []`, `sectionOrder`, and `hiddenSections` on `resumes` and `versions` | None required (optional fields on `resumes`; `resumeRepository.delete` clears dangling `variantOf` references on children) |
| **Backup (`src/modules/backup/`)** | Keep `BACKUP_SCHEMA_VERSION = 1`; round-trip `volunteer` via `resumeDocumentSchema`; add legacy v1 fixture restore test | Keep `BACKUP_SCHEMA_VERSION = 1`; in `transactionalRestore.ts`, keep `variantOf` when parent exists in resulting store and clear `variantOf` when parent is absent |

## Options considered and rejected

- **Option A — Bump `RESUME_SCHEMA_VERSION` and `BACKUP_SCHEMA_VERSION` to `2` for every additive feature:** rejected because it creates a version matrix across every backup/version-snapshot fixture for non-breaking additions and increases entry-bundle Zod schema duplication.
- **Option B — Drop `.strict()` from `resumeDocumentSchema`:** rejected because `.strict()` protects against typo drift and hostile/malformed backup payloads (tested in `RF-169` and `RF-184`).

## Consequences

- Existing v1 IndexedDB databases and v1 JSON backups upgrade deterministically and losslessly on open/restore.
- Older app versions safely refuse newer backups without corrupting local storage.
- Entry-bundle impact stays minimal because normalization is a ~15-line pure function.
