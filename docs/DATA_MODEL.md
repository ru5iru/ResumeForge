# Data model and persistence

Proposed schema v1; implement as Zod schemas with inferred TypeScript types. IDs generated via `crypto.randomUUID()`. All timestamps UTC ISO-8601; user dates keep precision. No `Date` conversion for year-only values.

```ts
type PartialDate = { year: number; month?: number };
type SectionKey = 'summary' | 'experience' | 'education' | 'skills' | 'projects' | 'certifications' | 'achievements' | 'languages' | 'publications' | `custom:${string}`;
interface ResumeDocument {
  schemaVersion: 1;
  id: string; title: string; revision: number;
  createdAt: string; updatedAt: string;
  contact: { fullName: string; email?: string; phone?: string; location?: string; links: { id: string; label: string; url: string }[] };
  summary?: string;
  experience: { id: string; company: string; role: string; location?: string; start?: PartialDate; end?: PartialDate; current: boolean; bullets: {id: string; text: string}[] }[];
  education: { id: string; institution: string; qualification: string; field?: string; start?: PartialDate; end?: PartialDate; grade?: string }[];
  skills: { id: string; label: string; items: {id: string; text: string}[] }[];
  projects: { id: string; title: string; description?: string; links: {id: string; label: string; url: string}[]; bullets: {id: string; text: string}[] }[];
  certifications: { id: string; name: string; issuer?: string; issued?: PartialDate; expires?: PartialDate; url?: string }[];
  achievements: {id: string; text: string}[];
  languages: {id: string; text: string}[];
  publications: {id: string; text: string}[];
  customSections: {id: string; heading: string; entries: {id: string; text: string}[]}[];
  sectionOrder: SectionKey[]; hiddenSections: SectionKey[];
  layout: { templateId: string; templateVersion: string; pageSize: 'A4' | 'Letter'; fontId: string; fontSizePt: number; marginMm: number; spacing: 'compact' | 'normal' | 'relaxed'; spacingOverrides?: { lineSpread?: number; paragraphGapPt?: number; sectionGapPt?: number; entryGapPt?: number; bulletGapPt?: number; headingGapPt?: number }; sectionSpacing?: Record<string, { gapAbovePt?: number; entryGapPt?: number }>; colors?: { background?: string; text?: string; heading?: string } };
}
```

`layout.spacingOverrides` is optional (ADR-0009): each field is a bounded number (line spacing 0.90–1.40, paragraph gap 0–12 pt, section gap 0–28 pt, entry gap 0–20 pt, bullet gap 0–6 pt) that replaces the matching part of the `spacing` preset. An absent field means the preset value, and a document without the object renders exactly as before. An older app version rejects a document or backup that contains it.

`layout.sectionSpacing` is optional (ADR-0012): a record from a section key (a standard key or `custom:<uuid>`) to `{ gapAbovePt?: 0–40, entryGapPt?: 0–20 }`, at most 20 entries. `gapAbovePt` replaces the space above that section's heading and `entryGapPt` the space between its entries; each falls back to the document-wide override, then to the preset. `spacingOverrides.headingGapPt` (0–12 pt) adds space between every heading and its content. Absent fields change nothing, so documents without them render byte-identical LaTeX. An older app version rejects a document or backup that contains them.

`layout.colors` is optional (ADR-0010): `background`, `text` and `heading` are each an uppercase six-digit hex such as `#1A2B3C`. An absent field means white page, black text, and a heading that follows the text colour. Saving is refused when text or heading contrast against the background is below 4.5:1, or when the accent colour has less than 3:1 on a chosen background. A document without the object renders exactly as before. An older app version rejects a document or backup that contains it.

`photo` is an optional top-level field of the resume document (ADR-0011): `{ jpegBase64, widthPx, heightPx, altText? }`. `jpegBase64` is base64 of a JPEG (the schema checks the JPEG signature and a limit of 150,000 decoded bytes), `widthPx` equals `heightPx` and lies between 200 and 800 (the editor produces 400), and `altText` is at most 120 characters. `layout.photoShape` is optional, `circle` or `square`. The editor re-encodes every chosen image in the browser, so EXIF and other metadata are never stored. A document without `photo` renders exactly as before, and templates that do not support a photo ignore it. Duplicates, backups, restores and conflict copies carry the photo; saving other fields keeps it, and removing it needs an explicit `photo: undefined` in the update. An older app version rejects a document or backup that contains the field. The `photoHeader` template id (RF-316) joins the template id enum; like the photo fields, an older app version rejects a document that uses it, so downgrade after choosing Photo header is not supported.

Allow draft blanks; validate readiness separately (nonempty name and at least one visible substantive section recommended; absent contact warning). Dates: month 1–12; reject current + end; flag reversed known dates, do not fill missing values. Section order unique and contains all registered visible/hidden sections. IDs stable across reorder. Links allow https/http and explicit mailto only where appropriate; no javascript/data/file. Trim only with explicit documented policy. Preserve Unicode.

| Object store | Primary key / indexes | Record |
|---|---|---|
| resumes | id; updatedAt | canonical document |
| sourceOverrides | resumeId | source, baseRevision, baseHash, updatedAt |
| versions | id; resumeId, [resumeId+createdAt] | immutable snapshot + source mode, artifact ID |
| artifacts | id; resumeId, sourceHash, pdfHash | source UTF-8, PDF Blob, compiler/template versions, validation report |
| drafts | resumeId | draft payload, baseRevision, updatedAt |
| preferences | key | versioned settings |

Templates are bundled immutable files, not database truth; optional future custom templates require separate design. Dexie schema version separate from resume schema version. Migration fixtures for every previous release. Update via transactional compare-and-set revision; multi-tab conflict must be explicit. Delete cascades only within matching resume. Restore snapshot creates new revision. Backups versioned; validate every row, relationships and artifact hashes before atomic write; never accept future version silently. Browser quota is variable; offer storage estimate, persistent request and explicit backup. Raw import text retained during review; only persist after user elects to keep it. Artifacts can be removed by user; never silently prune versions.
