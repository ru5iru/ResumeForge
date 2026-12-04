# Product specification

## Goal and scope

Convert user-provided resume facts into a clean single-column LaTeX resume and a real PDF, entirely on the device. Users control all content. Supported desktop baseline: current Chrome and Edge on Windows; Firefox browser mode is a compatibility target. Other OS/browser combinations are best effort until tested. PWA installability depends on browser support. English UI and Latin-script content are MVP defaults, with accented Latin text and symbols required; broader script support must be demonstrated, not presumed.

| Requirement | Behavior |
|---|---|
| RFN-01 Input | Paste raw text, import UTF-8 TXT, or start a blank structured resume; no PDF/DOCX import. |
| RFN-02 Parsing | Deterministic labeled/section-based extraction; ambiguous candidates require review, unknown lines never disappear. |
| RFN-03 Content editor | Contact, summary, experience, skills, education, projects, certifications, optional achievements/languages/publications/custom sections; reorder and hide without deleting. |
| RFN-04 Templates | Four original ATS-oriented one-column templates: Classic, Modern, Professional, Academic. Select without changing facts. A4 default, US Letter option. |
| RFN-05 Source | Generate valid LaTeX using escaping, edit raw source in independent custom mode, explicitly restore generated mode. |
| RFN-06 Compilation | Compile actual LaTeX locally, with cancellation/timeouts and readable errors. No fake PDF or HTML-print substitute. |
| RFN-07 Preview/export | Page controls, zoom, selectable text where PDF supports it; exact source and current matching PDF downloads. |
| RFN-08 Validation | Extract text and compare expected visible content/order, show pass/warn/fail/not assessed with evidence and caveats. |
| RFN-09 Storage | IndexedDB, autosave, CRUD, duplication, revision conflicts, snapshots, recover drafts, quota errors. |
| RFN-10 Backup | Single JSON export and full local backup/restore with versioning and explicit confirmation. |
| RFN-11 Offline | After installation and verified asset cache, create/edit/compile/validate/export without connectivity. No remote package fallback. |
| RFN-12 Privacy | No external transmission of resume content, no analytics, local assets only, clear deletion controls. |

## User journey

Dashboard → New → choose text/TXT/manual → review extracted fields (if applicable) → structured editor → template and formatting → generate → compile → preview → technical validation → download. Save a version on explicit successful generation, not on every keystroke. User can revisit past snapshots and restore into a new revision. The source editor switches to custom mode; subsequent structured changes never overwrite the override without confirmation.

### UX states

Dashboard: empty, loading, ready, storage failure. Import: invalid encoding, too large, no headings, ambiguous and unparsed. Editor: clean, dirty, saving, saved, error, conflict. Compiler: unavailable, initializing, ready, compiling, cancelled, timed out, failed, success. Preview: none, current, stale, error. Validation: not run, running, current, stale, failed. Offline: online/not ready, downloading assets, verified offline-ready, offline/not ready. In all failure cases preserve entered text.

## Acceptance scenarios

- Given well-labeled text, review fields and generate an accurate document; every source line is mapped or listed as unparsed.
- Given ambiguous free prose, flag uncertainty and allow manual correction; never fabricate a company, title, date or achievement.
- Given four templates, changing template preserves facts; each compiles and extracts text in logical order.
- Given custom LaTeX, structured edits prompt keep/replace/restore; no silent overwrite or reverse parsing.
- Given a failed/stale compile, show the prior PDF explicitly as stale; do not export it as current.
- Given a browser restart, saved content is recoverable; storage failure has visible warning and export path.
- Given a clean installed app with all approved assets cached, disconnect the network and complete the full workflow.
- Given a backup, restoration validates first and commits atomically; invalid backups do not modify storage.

## Out of scope

AI, job matching, automated achievement rewriting, guaranteed ATS scores/rank, accounts, sync, collaboration, cloud compilation, arbitrary third-party template import, PDF/DOCX upload, cover letters, native packaging for MVP. Full TeX ecosystem support is not required; supported engine/package/script scope documented after POC.

## Proposed limits (owner may tune after POC)

TXT 1 MiB; structured text 100,000 characters; custom source 256 KiB UTF-8; backup 50 MiB; compile timeout 30 seconds warm / 90 seconds initialization; capped diagnostics 64 KiB; PDF 20 MiB and 20 pages; no artificial one-page constraint. Validate sizes before processing where practical. Never silently truncate resume content. These are proposed engineering guardrails, not measured engine capabilities.
