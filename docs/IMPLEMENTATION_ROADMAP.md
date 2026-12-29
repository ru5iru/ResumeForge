# Implementation roadmap

**321 atomic tasks · 36 phases.** Each task is one PR-sized change or a focused spike. See `TASKS.json` for current status; the starter is not evidence of completion.

Execute in order. Each task explicitly depends on the prior task to keep a single active change. A dependency may be relaxed only via documented ADR and updated plan. Phase gates require evidence; do not merge downstream work if a gate fails. Optional native packaging is excluded from MVP.

Owner-approved exception (2026-12-04): execute supplemental RF-160 after accepted RF-001 and before continuing RF-002. Existing IDs and dependencies are preserved. RF-160 provides an early development preview; RF-153 retains production deployment hardening. See [ADR-003](adr/0003-github-pages-preview.md).

## Phase index

| Phase | Task range | Count |
|---|---|---:|
| 0 · Bootstrap and compiler feasibility | RF-001–RF-011, RF-160 | 12 |
| 1 · Engineering foundation | RF-012–RF-021 | 10 |
| 2 · Canonical domain and storage | RF-022–RF-044 | 23 |
| 3 · Input and deterministic parsing | RF-045–RF-065 | 21 |
| 4 · Structured resume editor | RF-066–RF-084 | 19 |
| 5 · LaTeX source and templates | RF-085–RF-098 | 14 |
| 6 · Browser compiler and source workspace | RF-099–RF-115 | 17 |
| 7 · ATS technical validation | RF-116–RF-129 | 14 |
| 8 · Backup, privacy and offline | RF-130–RF-144 | 15 |
| 9 · Release hardening | RF-145–RF-155 | 11 |
| 10 · Optional native packaging (post-MVP) | RF-156–RF-159 | 4 |
| 11 · Live feature wiring and full-feature QA | RF-161–RF-170 | 10 |
| 12 · Exhaustive interaction, negative-path, and defect-fix verification | RF-171–RF-185 | 15 |
| 13 · Post-QA feature enhancements | RF-186–RF-186 | 1 |
| 14 · Truthful status and silent-corruption guard | RF-187–RF-190 | 4 |
| 15 · Protect user data | RF-191–RF-196 | 6 |
| 16 · Ship the approved BusyTeX compiler (ADR-0002) | RF-197–RF-202 | 6 |
| 17 · Working offline PWA | RF-203–RF-205 | 3 |
| 18 · Missing UI, usability, accessibility and performance | RF-206–RF-214 | 9 |
| 19 · Human-centred usability and worst-case recovery | RF-215–RF-228 | 14 |
| 20 · Overlooked flows: titles, validation, templates, offline failure, restore and terminology | RF-229–RF-239 | 11 |
| 21 · Visual density, header hierarchy, and workspace space utilization | RF-240–RF-244 | 5 |
| 22 · Re-audit fixes | RF-245–RF-260 | 16 |
| 23 · Improvement round | RF-261–RF-302 | 42 |
| 24 · Workbench space and Create page | RF-303–RF-303 | 1 |
| 25 · Custom section spacing | RF-304–RF-304 | 1 |
| 26 · Copy declutter | RF-305–RF-305 | 1 |
| 27 · Page-fit feedback | RF-306–RF-306 | 1 |
| 28 · Resume colours | RF-307–RF-307 | 1 |
| 29 · Entry bundle headroom | RF-308–RF-308 | 1 |
| 30 · CI hygiene | RF-309–RF-309 | 1 |
| 31 · Forced colours and hover | RF-310–RF-310 | 1 |
| 32 · Editor header row | RF-311–RF-311 | 1 |
| 33 · Photo foundation | RF-312–RF-315 | 4 |
| 34 · New templates | RF-316–RF-319 | 4 |
| 35 · Carry-over improvements | RF-320–RF-321 | 2 |
| 36 · Post-1.0.0 QA fixes | RF-322–RF-337 | 16 |

## 0 · Bootstrap and compiler feasibility

**Exit gate:** A pinned, license-reviewed browser engine compiles the fixture offline; evidence recorded. If no candidate passes, stop and decide native desktop vs reduced scope.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-001 — Resolve and lock starter dependencies | package-lock.json; replace CI npm install with npm ci | Clean npm ci succeeds; npm run check passes; commit lockfile; audit dependencies. | None |
| RF-002 — Record baseline environment | docs/evidence/compiler-poc.md with OS, browsers, Node, engine candidates | Versions and repeatable commands recorded; synthetic fixtures only. | RF-001 |
| RF-003 — Audit compiler licenses | Compare SwiftLaTeX and BusyTeX licenses, TeX packages and fonts; ADR recommendation | Exact revisions, license texts, obligations and source-distribution plan recorded; owner approves compatible licensing. | RF-002 |
| RF-004 — Pin SwiftLaTeX candidate | Local-only candidate manifest and asset checksums | All files have version, SHA-256 and provenance; no unpinned CDN runtime URLs. | RF-003 |
| RF-005 — Compile sample in SwiftLaTeX | Minimal browser spike under experiments/compiler/ | Real PDF bytes open; fixture headings and characters extract in order; logs captured. | RF-004 |
| RF-006 — Pin BusyTeX candidate | Separate candidate manifest and asset checksums | License reviewed; exact revisions and checksums recorded; no runtime CDN. | RF-003 (updated from RF-005 per owner approval after SwiftLaTeX RF-005 blocker) |
| RF-007 — Compile sample in BusyTeX | Second isolated browser spike | Same fixture, metrics and extraction tests as SwiftLaTeX; document any blocker rather than fabricate results. | RF-006 |
| RF-008 — Test Unicode and package coverage | Compiler fixture for accented names, symbols, ligatures and declared script scope | All supported characters extract; unsupported scripts produce explicit warning; required packages listed. | RF-007 |
| RF-009 — Test engine offline | Local assets or pre-cache proof, network capture | After installation, disable network and compile successfully; no third-party request or resume data transfer. | RF-008 |
| RF-010 — Benchmark and cancel compilation | Timing/size/memory observations; runaway fixture | Cold/warm medians and asset size recorded; runaway job terminates; next compile works. | RF-009 |
| RF-011 — Select compiler and sign off gate | ADR-002 and evidence; selected engine or no-go | Chrome and Edge test results, licensing, offline/privacy, Unicode and cancellation verified; Firefox results recorded; approved by owner. | RF-010 |

## 1 · Engineering foundation

**Exit gate:** Clean checkout installs and all configured CI gates run; UI shell is navigable.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-012 — Configure formatter | Prettier config and format scripts | Format check passes and detects an intentionally unformatted fixture. | RF-011 |
| RF-013 — Configure lint | ESLint TypeScript/React rules and lint script | Lint fails for a known violation and passes for source. | RF-012 |
| RF-014 — Configure unit framework | Vitest setup and example test | npm run test:unit executes one passing and one deliberately failing example during verification. | RF-013 |
| RF-015 — Configure browser testing | Playwright config and smoke test | Chromium opens the app; trace retained on failure. | RF-014 |
| RF-016 — Enforce CI checks | Workflow for lockfile, format, lint, typecheck, unit, build, E2E | Clean CI passes; deliberate test failure blocks a PR; report permissions minimal. | RF-015 |
| RF-017 — Add design tokens | Local CSS tokens; Tailwind configuration | Light/dark tokens meet contrast checks; no external font requests. | RF-016 |
| RF-018 — Add accessible primitives | Button, field, dialog components; selective shadcn usage | Keyboard, labels, focus and error states verified. | RF-017 |
| RF-019 — Add routing | Dashboard, create, editor, templates, settings routes | Static hosting works using hash routing; unknown route handled. | RF-018 |
| RF-020 — Build app layout | Navigation and main content slots | Keyboard navigation, responsive split and narrow screen layout checked. | RF-019 |
| RF-021 — Add error boundary | Application error and recovery screen | Simulated render error offers reload without exposing personal data. | RF-020 |

## 2 · Canonical domain and storage

**Exit gate:** Resume CRUD, migration, conflict and recovery tests pass in IndexedDB.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-022 — Define domain IDs and dates | core IDs, partial date types | Stable UUIDs; year/month validated without inventing precision. | RF-021 |
| RF-023 — Define contact schema | Zod personal information schema | Optional fields supported; invalid email/link flagged; Unicode accepted. | RF-022 |
| RF-024 — Define experience schema | Zod experience and bullet schemas | Current role cannot have end date; known chronological errors flagged. | RF-023 |
| RF-025 — Define education schema | Zod education schema | Optional grades and year-only dates preserved. | RF-024 |
| RF-026 — Define skill schema | Zod skill categories and ordering | Whitespace normalized only on request; IDs stable. | RF-025 |
| RF-027 — Define project schema | Zod projects schema | Links validated; bullets and technologies remain separate. | RF-026 |
| RF-028 — Define certification schema | Zod certification schema | Issuer, dates and optional credential URL retained. | RF-027 |
| RF-029 — Define optional sections | Achievements, languages, publications and custom sections schema | Unknown section content is preserved; empty sections omitted from output. | RF-028 |
| RF-030 — Define template settings | A4/Letter, approved fonts, bounded spacing schema | Invalid settings rejected; default settings deterministic. | RF-029 |
| RF-031 — Compose resume schema | Versioned canonical ResumeDocument schema | Synthetic valid fixture parses; malformed and future-version data handled. | RF-030 |
| RF-032 — Define source and artifact schemas | Source override, generated artifact, validation and version types | Source revision and PDF identity can be matched; detached source explicit. | RF-031 |
| RF-033 — Create IndexedDB adapter | Dexie database, typed tables and indexes | Database opens in browser; duplicate ID constraints and indexes verified. | RF-032 |
| RF-034 — Define storage migrations | Versioned migration runner and fixtures | Old fixture upgrades without losing data; incompatible future DB fails safely. | RF-033 |
| RF-035 — Implement create | Resume repository create operation | New record round trips with timestamps and revision 1. | RF-034 |
| RF-036 — Implement read and list | Repository get/list operations | Missing ID returns typed not-found; deterministic updated sort. | RF-035 |
| RF-037 — Implement revisioned update | Transactional compare-and-set update | Stale revision rejected; no silent overwrites across tabs. | RF-036 |
| RF-038 — Implement duplication | Repository copy operation | New IDs and independent content; no shared mutable state. | RF-037 |
| RF-039 — Implement deletion | Transactional delete including owned artifacts and versions | Only target resume removed; failure rolls back. | RF-038 |
| RF-040 — Implement snapshots | Version creation and restore transactions | Restoring creates a new revision and leaves previous snapshot intact. | RF-039 |
| RF-041 — Implement autosave service | Debounced serialized saves with flush | Rapid edits persist last revision; failures visible; navigation flush tested. | RF-040 |
| RF-042 — Implement draft recovery | Draft repository and recovery logic | Interrupted editing restores draft without overwriting newer saved revision. | RF-041 |
| RF-043 — Implement multi-tab conflict UI | Revision conflicts and reload/duplicate choices | Two tabs cannot silently lose data. | RF-042 |
| RF-044 — Implement quota failure handling | Typed quota/storage errors and recovery paths | Quota failure keeps editor contents and offers export; no success toast. | RF-043 |

## 3 · Input and deterministic parsing

**Exit gate:** Raw text, TXT and manual entry work; ambiguous/unparsed content remains available and no invented facts enter the resume.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-045 — Build dashboard list | Resume cards and empty state | List sorted; empty state links to create. | RF-044 |
| RF-046 — Add dashboard create action | New document route | Blank record created only once; cancel leaves no unwanted record. | RF-045 |
| RF-047 — Add duplicate action | Dashboard duplicate control | Duplicate independent; correct new title. | RF-046 |
| RF-048 — Add delete confirmation | Accessible confirmation dialog | Cancel leaves data; confirm removes correct record. | RF-047 |
| RF-049 — Add raw input view | Plain text area with length limit | Original text retained; no HTML interpretation. | RF-048 |
| RF-050 — Add TXT upload | File picker and local read | UTF-8/BOM accepted; unsupported binary and oversized file rejected. | RF-049 |
| RF-051 — Normalize parsing copy | Line-ending and whitespace normalization | Raw text remains unchanged; source line offsets mapped. | RF-050 |
| RF-052 — Detect headings | Alias-based section classifier | Known headings mapped; unknown headings retained. | RF-051 |
| RF-053 — Extract labeled name | Explicit name label rule | Unlabeled ambiguous name left for review; never guessed. | RF-052 |
| RF-054 — Extract contacts | Email, phone, safe URL candidates | Multiple candidates shown; no unsupported country inference. | RF-053 |
| RF-055 — Extract dates | Partial date and Present rules | Year-only precision preserved; ambiguous numeric dates flagged. | RF-054 |
| RF-056 — Extract experience blocks | Labeled employer/title and bullet rules | Unknown title/company left blank; bullets retained in order. | RF-055 |
| RF-057 — Extract education blocks | Labeled institution/qualification rules | Unrecognized lines preserved; no degree inference. | RF-056 |
| RF-058 — Extract skills | Delimited skills and categories | C++, C#, .NET and R&D preserved; no skill invention. | RF-057 |
| RF-059 — Extract projects | Labeled project sections | Unknown details retained for manual review. | RF-058 |
| RF-060 — Extract certifications and extras | Labeled certifications and optional sections | No issuer/date guesses; unparsed lines retained. | RF-059 |
| RF-061 — Build provenance report | Candidate source ranges and warnings | Every nonblank line mapped or listed as unparsed. | RF-060 |
| RF-062 — Build review screen | Accept/edit/reject candidate fields | No ambiguous field silently applied; source visible side-by-side. | RF-061 |
| RF-063 — Commit reviewed input | Create resume from approved candidates | Only approved fields saved; raw text retention choice honored. | RF-062 |
| RF-064 — Add manual entry path | Blank editor route | No parser or AI needed; same schema used. | RF-063 |
| RF-065 — Add parser regression fixtures | Labeled, sparse, mixed, ambiguous and Unicode fixtures | Deterministic output and zero silent line loss in fixtures. | RF-064 |

## 4 · Structured resume editor

**Exit gate:** Every supported section editable, reorderable and validated; save failures and unsaved changes visible.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-066 — Add editor state store | Zustand session state with canonical revision | Switching resume cannot leak previous state. | RF-065 |
| RF-067 — Add editor layout | Section navigation, form area and preview placeholder | Desktop split view and keyboard focus tested. | RF-066 |
| RF-068 — Add contact form | React Hook Form fields with schema validation | Valid edits saved; invalid links not activated. | RF-067 |
| RF-069 — Add summary form | Multiline summary | Preserves line breaks; blank summary excluded. | RF-068 |
| RF-070 — Add experience list | Add/remove role cards | Stable IDs; remove confirmation. | RF-069 |
| RF-071 — Add experience detail form | Employer, role, location, dates | Chronology and current-role validation shown. | RF-070 |
| RF-072 — Add experience bullet editor | Add/edit/remove/reorder bullets | Keyboard reorder works; content preserved. | RF-071 |
| RF-073 — Add education editor | Repeatable education fields | Year-only dates retained; add/remove verified. | RF-072 |
| RF-074 — Add skills editor | Categories and skill items | Punctuation retained; reorder accessible. | RF-073 |
| RF-075 — Add projects editor | Repeatable project fields and bullets | Safe links and stable IDs verified. | RF-074 |
| RF-076 — Add certifications editor | Repeatable credential fields | Optional dates and URLs supported. | RF-075 |
| RF-077 — Add optional section editor | Achievements, languages, publications, custom | No unrecognized data discarded. | RF-076 |
| RF-078 — Add section visibility | Visible/hidden state controls | Hidden data preserved; hidden output omitted. | RF-077 |
| RF-079 — Add section ordering | Keyboard up/down and optional drag controls | Order persists and applies to source. | RF-078 |
| RF-080 — Add entry ordering | Repeatable entry reordering | IDs remain stable; no accidental edits. | RF-079 |
| RF-081 — Add formatting settings | Page size, fonts and spacing bounds | Invalid values rejected; defaults restored safely. | RF-080 |
| RF-082 — Connect autosave | Save status, retries, navigation guard | Quota/conflict warnings visible; latest draft export available. | RF-081 |
| RF-083 — Add deterministic suggestions | Duplicate bullet, inconsistent date, long bullet warnings | Suggestions never automatically rewrite or invent metrics. | RF-082 |
| RF-084 — Add editor integration tests | Representative full editing journey | Save/reopen preserves all fields and ordering. | RF-083 |

## 5 · LaTeX source and templates

**Exit gate:** Four original templates render deterministically; escaping and reading-order fixture tests pass.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-085 — Implement plain text escaping | Pure LaTeX escaping function | All ten special characters escaped once; input cannot insert commands. | RF-084 |
| RF-086 — Implement safe hyperlink rendering | Separate URL validation/encoding path | Only approved schemes; unsafe braces/control sequences rejected; test percent/hash. | RF-085 |
| RF-087 — Implement date formatter | Pure partial-date rendering | Year precision and Present retained; no locale drift. | RF-086 |
| RF-088 — Implement section renderer | Optional sections and ordering | Hidden/empty sections omitted; headings standard. | RF-087 |
| RF-089 — Implement bullet renderer | Itemize renderer with escaped entries | Multi-line text handled; user input cannot escape itemize. | RF-088 |
| RF-090 — Implement template contract | Registry with template ID/version and engine requirements | Unknown IDs fail clearly; version pinned. | RF-089 |
| RF-091 — Build Classic template | Original one-column classic source | Compiles fixture and extracts expected anchors in order. | RF-090 |
| RF-092 — Add Modern template | Original one-column modern typography | Same content and extraction parity as Classic. | RF-091 |
| RF-093 — Add Professional template | Original experience-forward template | Section order remains user-controlled; extraction parity. | RF-092 |
| RF-094 — Add Academic template | Original education/publications-friendly template | Optional sections compile and extract; no complex tables. | RF-093 |
| RF-095 — Apply layout preferences | A4/Letter and bounded spacing | Both page sizes compile; no unchecked raw commands. | RF-094 |
| RF-096 — Add page overflow handling | Warnings from compiler and fixture tests | Long bullets and 3-page resume do not silently clip or shrink. | RF-095 |
| RF-097 — Build template gallery | Cards with synthetic previews and template settings | Selection does not mutate resume content or override custom source silently. | RF-096 |
| RF-098 — Create template regression matrix | All templates × special chars, empty sections, long resume, Unicode | Compiler and text extraction pass per supported scope; failures block release. | RF-097 |

## 6 · Browser compiler and source workspace

**Exit gate:** Real PDF generated in browser; worker failure/cancellation recover; source overrides cannot be lost.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-099 — Implement selected compiler adapter | CompilerPort provider implementation | Fixture compiles with approved local assets; no stub success. | RF-098 |
| RF-100 — Implement asset loader | Versioned manifest and integrity checks | Corrupted or missing asset fails closed; no remote fallback. | RF-099 |
| RF-101 — Implement worker protocol | Typed init/compile/progress/result/cancel messages | Unknown messages rejected; bytes transferred safely. | RF-100 |
| RF-102 — Implement worker lifecycle | Single job scheduler and disposal | Repeated init/dispose leaves no orphan worker. | RF-101 |
| RF-103 — Add cancellation and timeout | Terminate worker and recreate after abort | Runaway job ends; next job succeeds. | RF-102 |
| RF-104 — Implement latest-job handling | Revision/hash keyed compile coordinator | Stale result never replaces latest preview or export. | RF-103 |
| RF-105 — Implement log parsing | Bounded compiler logs and line error mapping | Invalid TeX shows actionable diagnostics; no analytics/log upload. | RF-104 |
| RF-106 — Integrate PDF.js viewer | Render page canvas and accessible text layer | Real sample PDF displayed; malformed PDF error handled. | RF-105 |
| RF-107 — Add viewer controls | Page navigation, zoom, fit width | Bounds and keyboard behavior tested. | RF-106 |
| RF-108 — Add preview compile controls | Compile, cancel, status, last-successful preview | Outdated preview clearly labeled; export cannot mismatch source. | RF-107 |
| RF-109 — Integrate CodeMirror | LaTeX editor with line numbers and syntax | Editing retains text; keyboard and screen-reader smoke tests. | RF-108 |
| RF-110 — Add custom-source mode | Store override and base revision/hash | Structured data never mutated from arbitrary TeX. | RF-109 |
| RF-111 — Add divergence guard | Regenerate/keep custom/return to generated options | Template change cannot silently overwrite override. | RF-110 |
| RF-112 — Add source download | Exact selected UTF-8 .tex and safe filename | Downloaded bytes equal editor source. | RF-111 |
| RF-113 — Add PDF download | Current successful PDF bytes only | Stale/failed compile blocks current PDF export; old version explicitly selectable. | RF-112 |
| RF-114 — Persist successful generation | Snapshot source, PDF, hashes, engine/template metadata | Atomic commit; storage failure still permits explicit file download. | RF-113 |
| RF-115 — Add source workspace E2E | Edit, compile, cancel, restore and export | Artifacts match active source; no stale-job races. | RF-114 |

## 7 · ATS technical validation

**Exit gate:** Reports distinguish pass/warn/fail/not assessed; PDF extracted text and expected structure compared; no universal ATS score.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-116 — Extract PDF text | PDF.js page text and geometry adapter | Text extraction works page-by-page; empty/image-only PDF fails. | RF-115 |
| RF-117 — Normalize extracted text | Whitespace, Unicode normalization and line-break rules | Special characters preserved; normalization tested with ligatures. | RF-116 |
| RF-118 — Build expected text model | Canonical visible fields and headings | Hidden sections excluded; source override expected-content caveat explicit. | RF-117 |
| RF-119 — Implement text completeness rule | Check expected contact/section/bullet anchors | Missing expected token detected; no invented content. | RF-118 |
| RF-120 — Implement reading order rule | Ordered anchors across pages | Deliberately swapped fixture fails or warns with evidence. | RF-119 |
| RF-121 — Implement contact readability rule | Check visible supplied email/phone | Missing supplied contact flagged; absent optional contact not failure. | RF-120 |
| RF-122 — Implement headings rule | Recognizable section heading checks | Unusual headings warning; custom mode not silently assumed compliant. | RF-121 |
| RF-123 — Implement duplicate detection | Unexpected repeated text heuristic | Repeated legitimate entries not silently labeled failure. | RF-122 |
| RF-124 — Implement layout heuristic | Text coordinates, page density and overlap warnings | Two-column/overlap fixture flagged; uncertain geometry marked not assessed. | RF-123 |
| RF-125 — Implement font diagnostic | Check available font/Unicode evidence | Unsupported font embedding inspection marked not assessed, not passed. | RF-124 |
| RF-126 — Implement date and length checks | Consistency and page-count guidance | No hard one-page requirement; partial dates accepted. | RF-125 |
| RF-127 — Implement report aggregator | Versioned rules and severity counts | Every check includes evidence, limitation and corrective action. | RF-126 |
| RF-128 — Build validation panel | Report and extracted-text inspection | User can review order; no universal ATS guarantee or ranking claim. | RF-127 |
| RF-129 — Add validation regressions | Good, image-only, missing content, reorder and custom PDFs | False positives/negatives documented; run in CI. | RF-128 |

## 8 · Backup, privacy and offline

**Exit gate:** Offline installation gate passes; backup round-trip and privacy network tests pass.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-130 — Define backup envelope | Versioned JSON metadata and artifact encoding policy | Version, IDs, hashes and all resume data included; plaintext warning. | RF-129 |
| RF-131 — Implement single-resume export | JSON export including override and settings | Round-trip reproduces canonical fields; Unicode retained. | RF-130 |
| RF-132 — Implement full backup export | All resumes/versions/settings with optional artifacts | Size bounded; clear artifact omission policy; no hidden network. | RF-131 |
| RF-133 — Implement backup parser | Strict schema and size checks; safe JSON parsing | Malformed/future-version/oversized backup rejected without writes. | RF-132 |
| RF-134 — Implement restore preview | Counts, conflict and merge/replace choices | No data changes until explicit confirmation. | RF-133 |
| RF-135 — Implement transactional restore | Validate all rows then atomic restore | Conflict and mid-restore failure leave previous data intact. | RF-134 |
| RF-136 — Build storage settings | Estimate usage, persist request, delete controls | Unavailable API handled; deleting all requires explicit confirmation. | RF-135 |
| RF-137 — Add manifest | Local icons and installable metadata | Manifest validates; no external assets. | RF-136 |
| RF-138 — Add service worker shell cache | Versioned app shell precache | Offline navigation works after setup; secure context requirement documented. | RF-137 |
| RF-139 — Add compiler precache | Approved asset and package cache | Offline readiness shown only after integrity-checked assets complete. | RF-138 |
| RF-140 — Add offline readiness indicator | Readiness vs online status and retry | Network loss before setup shows honest blocker; editing still works. | RF-139 |
| RF-141 — Implement safe update flow | New worker activation after save/confirmation | Updates preserve DB and do not break in-flight compilation. | RF-140 |
| RF-142 — Apply CSP and network restrictions | Deployment policy; no third-party connect, narrow worker/WASM allowance | Compiler works; third-party beacon/fetch blocked; no remote fallback. | RF-141 |
| RF-143 — Audit local privacy | No telemetry, remote fonts or user content logs | Network capture with synthetic data shows only expected same-origin assets. | RF-142 |
| RF-144 — Test offline end-to-end | Installed app, edit, compile, validate, export, reopen | Chrome/Edge offline run passes; Firefox browser run recorded; no backend. | RF-143 |

## 9 · Release hardening

**Exit gate:** All release gates, documentation, licensing and backup/restore are verified before tagging v0.1.0 MVP.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-145 — Add accessibility checks | Automated and manual keyboard/contrast tests | No critical accessibility failures in main workflows. | RF-144 |
| RF-146 — Add performance budgets | Cold load, warm compile, memory and size evidence | Meet agreed gate budgets or document explicit owner waiver. | RF-145 |
| RF-147 — Add security abuse fixtures | TeX injection, runaway, unsafe links, hostile backup | Failures contained; no network/external file access. | RF-146 |
| RF-148 — Run dependency audit | Lockfile audit and third-party notices | No unresolved high/critical exploitable issues without approved risk exception. | RF-147 |
| RF-149 — Run browser matrix | Chrome/Edge Windows; Firefox browser mode; optional macOS | All supported matrix flows pass; unsupported features documented. | RF-148 |
| RF-150 — Run storage resilience tests | Eviction, quota, multi-tab and migration scenarios | No silent data loss; recovery/export behavior verified. | RF-149 |
| RF-151 — Verify PDF interoperability | Open PDFs and extract via independent native tool | All four templates pass Poppler and browser extraction fixtures. | RF-150 |
| RF-152 — Write end-user guide | Install, editor modes, backup, offline and limitations | Fresh user can complete workflow without developer tools. | RF-151 |
| RF-153 — Write deployment runbook | Static HTTPS, CSP, cache headers, rollback | Preview production build and rollback tested. | RF-152 |
| RF-154 — Complete release checklist | Evidence references and final status | No pending blocking tasks; CI green; license owner sign-off. | RF-153 |
| RF-155 — Tag release | Version/changelog and reproducible archive | Tag points to verified commit; no real resumes or secrets packaged. | RF-154 |

## 10 · Optional native packaging (post-MVP)

**Exit gate:** Optional, separately approved. Browser MVP does not depend on this phase.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-156 — Evaluate Tauri packaging | Native packaging ADR and threat model | Choose browser WASM reuse or local compiler; OS support and licenses documented. | RF-155 |
| RF-157 — Build Windows prototype | Tauri shell with minimum capabilities | Install/uninstall and local workspace verified; no broad filesystem access. | RF-156 |
| RF-158 — Validate data portability | Import/export between browser and native | Round-trip backup matches; separate origin storage explained. | RF-157 |
| RF-159 — Test native distribution | Signing, update and OS packaging evidence | Release owner accepts signing and distribution model before publishing. | RF-158 |

## Supplemental bootstrap task

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-160 — Set up GitHub Pages development preview | Checked main-only Pages workflow, repository Pages configuration, preview runbook and engineering evidence | npm ci and npm run check pass; production assets load under /ResumeForge/; Pages uses Actions; PR checks cannot deploy; owner review and first main deployment remain integration gates. | RF-001 |

## 11 · Live feature wiring and full-feature QA

**Exit gate:** Every built module (LaTeX source, divergence guard, PDF compile/preview/download, `.tex` export, ATS validation, backup/restore, storage settings, offline readiness) is wired into live routes and passes end-to-end Playwright QA across all positive and negative paths.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-161 — Wire LaTeX source editor, divergence guard, and .tex export into EditorPage | Mount generated/custom LaTeX mode toggle, LatexCodeEditor, SourceDivergenceGuard, and .tex download in EditorPage backed by sourceOverrideRepository | User can inspect generated .tex for all four templates, switch to custom LaTeX mode, resolve divergence without silent overwrite, and download a valid .tex file. | RF-159 |
| RF-162 — Wire local PDF compilation, preview pane, and PDF export into EditorPage | Mount PreviewCompilePane in EditorLayout secondary slot wired to local compiler worker, artifactRepository, freshness tracking, and pdfDownload | User can compile a resume locally, navigate pages/zoom/text layer, cancel an in-flight compile, see outdated-preview warnings on edits, and download a matching .pdf file while stale export is blocked. | RF-161 |
| RF-163 — Wire ATS technical readability panel into EditorPage | Run local ATS readability validation on compiled PDF artifacts and render AtsValidationPanel with extracted reading-order text inspector in EditorPage | Compiling a PDF populates live ATS checks, status counts, evidence/limitation/corrective actions, and extracted text order with honest non-guarantee disclaimer. | RF-162 |
| RF-164 — Wire backup export, restore preview, storage settings, and offline status into SettingsPage | Mount single/full JSON backup export, backup upload with RestorePreviewDialog and transactional restore, StorageSettingsPanel, and OfflineReadinessIndicator in SettingsPage | User can export/restore backups with plaintext warning and conflict preview, inspect/request persistent storage, view offline readiness, and delete all local data only after explicit confirmation. | RF-163 |
| RF-165 — Replace pre-MVP placeholders on DashboardPage with live workspace overview | Remove obsolete 'not implemented yet' starter notice on DashboardPage, mount OfflineReadinessIndicator, and wire live resume export/quick actions | Dashboard accurately reflects live local-first capabilities, shows offline readiness and saved resumes with open/duplicate/delete/backup actions, and keeps all existing tests passing. | RF-164 |
| RF-166 — QA Round 1: Dashboard, Create, Guided Import, and Parser E2E verification | End-to-end Playwright QA coverage and defect fixes for Dashboard CRUD, UTF-8 .txt upload, raw text paste, deterministic parser, and ImportReviewScreen commit flow | Positive and negative paths (empty, oversized, invalid file, ambiguous/unparsed lines, accept/reject/edit, duplicate/delete confirmation) pass in Playwright E2E with synthetic fixtures. | RF-165 |
| RF-167 — QA Round 2: Structured Editor, Formatting, Section Controls, and Templates E2E verification | End-to-end Playwright QA coverage and defect fixes for all structured sections, link sanitization, partial dates, skills punctuation, section visibility/ordering, formatting bounds, and all four templates | All structured sections, reordering, visibility toggles, formatting bounds, and template switches persist across reloads without data loss, truncation, or layout overflow. | RF-166 |
| RF-168 — QA Round 3: LaTeX Source, Divergence Guard, PDF Compile, Preview, and .tex/.pdf Export E2E verification | End-to-end Playwright QA coverage and defect fixes for generated/custom LaTeX editing, divergence guard resolution, local PDF compilation, viewer controls, and real .tex/.pdf downloads | Browser downloads produce valid .tex and .pdf files matching active source; custom source is never silently overwritten; stale PDF export stays blocked until recompiled. | RF-167 |
| RF-169 — QA Round 4: ATS Validation, Backup/Restore, Storage Settings, and Multi-Tab Conflict E2E verification | End-to-end Playwright QA coverage and defect fixes for AtsValidationPanel, JSON backup round-trip, hostile backup rejection, RestorePreviewDialog modes, StorageSettingsPanel, and ConflictResolutionDialog | Backup export/restore round-trip is lossless; malformed backups fail without writes; delete-all requires explicit confirmation; multi-tab conflict preserves edits safely. | RF-168 |
| RF-170 — QA Round 5: Full-app Offline PWA, Privacy/CSP, Accessibility, Theme Sweep, and QA Sign-Off | Final full-app regression sweep across light/dark themes and desktop/mobile viewports, offline/CSP/WCAG AA verification, and updated docs/USER_GUIDE.md and docs/RELEASE_CHECKLIST.md | npm run check and npm run test:e2e pass 100% with zero regressions across all live features and documented QA sign-off. | RF-169 |

## 12 · Exhaustive interaction, negative-path, and defect-fix verification

**Exit gate:** Every route, button, form field, dialog, toggle, keyboard control, and negative/edge path across the entire application is verified end-to-end (including painted PDF canvas rendering), all discovered defects are fixed, and `npm run check` + `npm run test:e2e` pass 100%.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-171 — App Shell, Routing, Navigation, Theme Switcher, and Offline Bar interaction suite | Exhaustive E2E and component tests plus defect fixes for all routes, nav links, skip-to-content link, Light/Dark/System theme toggle persistence, OfflineReadinessIndicator online/offline/retry states, and AppLayout landmarks | Every route, nav link, unknown-hash fallback, theme mode, reload persistence, and offline/retry button passes in Playwright E2E and Vitest with zero regressions. | RF-170 |
| RF-172 — Shared UI Primitives and Dialogs interaction and keyboard suite | Exhaustive E2E and component tests plus defect fixes for Button variants/disabled/keyboard activation, Field/Input labels/hints/errors/ARIA, Dialog focus trap/Escape/backdrop/focus restoration, and SplitPane desktop/mobile layout | All shared UI primitives and dialogs satisfy keyboard accessibility, focus management, disabled-state guards, and responsive layout assertions. | RF-171 |
| RF-173 — Dashboard CRUD, Create Form, Resume List, and Delete Dialog interaction suite | Exhaustive E2E tests plus defect fixes for CreateResumeForm validation/cancel/single-flight submit, ResumeList empty state/open/duplicate/quick-backup actions, and DeleteResumeDialog cancel/Escape/confirm deletion | All Dashboard buttons, validation errors (empty/whitespace/max-length), single-flight double-click guards, and IndexedDB persistence/deletion flows pass cleanly. | RF-172 |
| RF-174 — Guided Import: Raw Text Paste and .txt File Upload interaction suite | Exhaustive E2E tests plus defect fixes for RawResumeInput paste/edit/clear/parse/validation and TxtFileUpload valid UTF-8, non-.txt, 0-byte, oversized, invalid UTF-8/binary rejection, and re-upload reset | Every positive and negative import input path produces deterministic feedback without crashing or mutating IndexedDB prematurely. | RF-173 |
| RF-175 — Guided Import: Deterministic Parser and Import Review Screen interaction suite | Exhaustive E2E tests plus defect fixes for ImportReviewScreen field edits, item accept/reject, Accept all unambiguous, unclassified/ambiguous line edit/assign/discard, Cancel/Back without writes, and Commit to Editor | Ambiguous lines remain reviewable without invented facts, Cancel writes zero records, and Commit creates a persisted resume opening in EditorPage. | RF-174 |
| RF-176 — Editor Chrome, Autosave Bar, Unload Guard, and Contact/Summary Forms suite | Exhaustive E2E tests plus defect fixes for EditorLayout navigation, EditorAutosaveBar states/retry/emergency JSON draft download, beforeunload guard, ContactForm fields/links/URL sanitization, and SummaryForm persistence | Every Contact and Summary field, unsafe URL rejection (javascript:/data:), autosave transition, and emergency draft download passes across reloads. | RF-175 |
| RF-177 — Experience List, Detail Form, Bullets, and Manual Entry Starter suite | Exhaustive E2E tests plus defect fixes for ManualEntryStarter, ExperienceList add/select/reorder/delete with boundary disabled states, ExperienceDetailForm partial dates/Present toggle/invalid-range warning, and ExperienceBulletEditor CRUD | Every Experience and Bullet button, date control, reorder boundary, and deletion persists cleanly across reloads without data loss. | RF-176 |
| RF-178 — Education, Skills, and Certifications Editors interaction suite | Exhaustive E2E tests plus defect fixes for EducationEditor CRUD/dates/reorder, SkillsEditor categories/items with punctuation and LaTeX-sensitive chars (C++, C#, .NET, % & $ # _), and CertificationsEditor CRUD/sanitized URLs | All Education, Skills, and Certifications fields, special characters, reorder controls, and deletions persist across reloads and escape safely in LaTeX. | RF-177 |
| RF-179 — Projects, Optional Sections, and Custom Sections Editors interaction suite | Exhaustive E2E tests plus defect fixes for ProjectsEditor CRUD/technologies/sanitized links/bullets, OptionalSectionEditor (Achievements, Languages, Publications), and CustomSectionEditor create/rename/entry CRUD/delete | All Projects, Optional, and Custom section controls persist cleanly across reloads and render safely into structured output. | RF-178 |
| RF-180 — Section Order, Visibility Controls, Formatting Settings, and Template Gallery suite | Exhaustive E2E tests plus defect fixes for SectionOrderControls up/down boundaries, SectionVisibilityControls hide/show toggles, FormattingSettingsForm page size/font/margin/spacing bounds, and TemplateGallery Classic/Modern/Professional/Academic switching | Section order, visibility omissions, formatting bounds, and all four template switches reflect accurately in generated LaTeX and persist across reloads. | RF-179 |
| RF-181 — LaTeX Source Workspace, Divergence Guard, and .tex Export interaction suite | Exhaustive E2E tests plus defect fixes for EditorSourceWorkspace Generated/Custom mode toggle, LatexCodeEditor edits/diagnostics/forbidden \write18 and path-traversal rejection, SourceDivergenceGuard Keep/Regenerate flows, and .tex download | Custom LaTeX is never silently overwritten, forbidden TeX constructs fail safely with diagnostics, and .tex download matches active source. | RF-180 |
| RF-182 — PDF Compile, Canvas Render, Viewer Controls, and .pdf Export interaction suite | Fix PreviewCompilePane/PdfViewer unstable onDocumentLoaded render-teardown loop and add exhaustive E2E/unit tests for non-blank painted PDF canvas pixels, Compile/Cancel/Export PDF freshness gating, Zoom/Fit/Page controls, keyboard shortcuts, text layer, and malformed PDF errors | Compiled PDFs paint visible non-blank pixels onto the viewer canvas in dev and preview builds with zero worker-restart loops; all viewer buttons, shortcuts, stale-export blocks, and .pdf downloads pass. | RF-181 |
| RF-183 — ATS Technical Readability Panel and Deterministic Suggestions interaction suite | Exhaustive E2E tests plus defect fixes for AtsValidationPanel rule expansion, pass/warn/fail counts, contact/headings/reading-order/completeness/layout/font checks, extracted text inspector, custom-source caveat, non-guarantee disclaimer, and SuggestionsPanel resolution | ATS checks populate accurately from compiled PDFs with honest technical-readability framing and deterministic suggestions update live without inventing facts. | RF-182 |
| RF-184 — Settings, Backup/Restore, Storage Quota, and Multi-Tab Conflict interaction suite | Exhaustive E2E tests plus defect fixes for StorageSettingsPanel usage/persist/backup/delete-all confirmation, RestorePreviewDialog all 3 modes and hostile/malformed/oversized JSON rejection, ConflictResolutionDialog Reload/Conflict Copy, and StorageQuotaBanner emergency export | All backup/restore modes, hostile-file rejections, delete-all confirmations, quota fallbacks, and multi-tab conflict resolutions pass without silent data loss. | RF-183 |
| RF-185 — Error Boundary, Full-Workflow Offline PWA, Privacy/CSP, and Responsive Keyboard suite | Exhaustive E2E tests plus defect fixes for ErrorBoundary crash recovery, complete offline workflow (create/edit/compile painted PDF/ATS/export with zero third-party network calls), desktop and narrow-viewport responsive checks, keyboard-only traversal, and updated docs/RELEASE_CHECKLIST.md | npm run check and npm run test:e2e pass 100% across all Phase 12 suites with zero third-party requests, zero regressions, and updated release evidence. | RF-184 |

## 13 · Post-QA feature enhancements

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-186 — Add downloadable editable sample .txt template to Guided Import | Local-only Download sample .txt button in TxtFileUpload backed by a synthetic UTF-8 sample resume template that parses cleanly through parseResume, plus unit/E2E round-trip tests and USER_GUIDE update | Clicking Download sample .txt downloads resumeforge-sample-resume.txt offline with zero network calls; editing and re-uploading it parses cleanly into ImportReviewScreen and commits to EditorPage. | RF-185 |

## Post-MVP audit findings (2026-12-11)

Audit of `main` at `0a7516c`, run as a local production build; the live deployment was not reachable from the audit environment. The existing lint, typecheck, unit, repository and end-to-end checks passed, so each fix below needs a regression test that would have caught it.

| Finding | Observed | Fixed by |
|---|---|---|
| F1 — PDF is not compiled from LaTeX | `localPreviewCompiler.ts` writes the PDF by hand; the BusyTeX engine selected in ADR-0002 is not wired in and no assets ship | RF-197–RF-199 |
| F2 — Characters silently disappear | `José Müller` exports as `Jos M ller`; `€20k` as `20k`; Sinhala vanishes. In `.tex`, `≥` or Sinhala stops pdfLaTeX | RF-188, RF-200 |
| F3 — Import loses employers and roles | Accepting `Senior Engineer, Acme Ltd` saves an empty company and role | RF-195, RF-196 |
| F4 — No autosave | Unsaved input is lost on section switch, reload and saves from other panels | RF-191, RF-192 |
| F5 — Offline mode does not work | Service worker never registered; shell precache lacks JavaScript and CSS; status values are hard-coded | RF-187, RF-203, RF-204 |

RF-187–RF-239 are fixes only. File-level approach, tests and risks for each task are in [AUDIT_FIX_PLAN.md](AUDIT_FIX_PLAN.md). New features from the audit (job-description matching, PDF/DOCX import, DOCX export, cover letters) are not scheduled.

### Second audit: real-user and worst-case scenarios (2026-12-11)

Scenarios were run in a browser as a person would use the app, including mistakes, interruptions and hostile conditions. Fixed by phase 19 unless noted.

| Finding | Observed | Fixed by |
|---|---|---|
| U1 — No route for PDF or Word resumes | Only .txt is accepted; a .pdf or .docx gets a terse refusal and no drag-and-drop exists | RF-215 |
| U2 — Word and PDF paste parses badly | ● and ○ bullets, tab-separated contact lines and an all-caps name are not recognised; the name became a custom section | RF-216 |
| U3 — Empty results are accepted silently | Gibberish import creates a blank resume; empty or nameless resumes export without warning | RF-217 |
| U4 — Validation is generic | An empty name and a phone of call me maybe save; a 500-character title fails with Resume document failed validation | RF-218 |
| U5 — Status messages contradict | After a failed Summary save the bar still shows Saved contact (revision 2) | RF-219 |
| U6 — Resumes look identical | Three Untitled Resume cards, UTC times, no preview, delete cannot be undone | RF-220 |
| U7 — Deleted or unknown resume | An unknown ID offers Start blank resume manually; saving after another tab deleted it fails with Resume record was not found | RF-221 |
| U8 — Blocked storage | Message says Could not open or migrate local IndexedDB storage while the page still says Offline ready | RF-222 |
| U9 — No data-safety nudges | Persistent storage is never requested and no backup reminder or last-backup date exists | RF-223 |
| U10 — Mobile ergonomics | 69 of 77 controls are under 44 px; 9 inputs are under 16 px; section tabs cut off at Educati; the page is 4,376 px tall | RF-224 |
| U11 — Focus and announcements | After route changes focus drops to the page start; save results are not announced | RF-225 |
| U12 — File names | A title with accents, quotes and emoji downloaded as download | RF-226 |
| U13 — No first-run guidance | A blank editor is a wall of forms with no next step | RF-227 |

Checked and fine: quota-full recovery offers backup and retry; 200% zoom has no horizontal scroll; keyboard order is logical; Enter in the title field creates the resume; double-clicking Create makes one resume.

### Third audit: overlooked flows (2026-12-11)

Run as a person with several resumes, patchy network and imperfect habits. Fixed by phase 20.

| Finding | Observed | Fixed by |
|---|---|---|
| V1 — Every tab is called ResumeForge | The title never changes on any route or for any resume | RF-229 |
| V3 — Empty entries save as success | Save education with no institution reports Saved education (revision 2) | RF-230 |
| V4 — Leaving loses typed text | Clicking Dashboard with unsaved Summary text gives no prompt | RF-231 |
| V5 — Templates apply to an unnamed resume | With three resumes, Use Academic changed the newest one with no picker | RF-232 |
| V6 — Offline Compile fails with a developer error | Failed to fetch dynamically imported module while the page says Offline ready | RF-233 |
| V7 — ATS passes empty resumes | A name and email alone shows Pass 6 | RF-234 |
| V8 — Custom mode ignores form edits quietly | A changed name never reached the .tex; the notice is far from the form | RF-235 |
| V10 — Restore wording is technical | Raw JSON errors, ISO dates and full-backup labels; focus stays on the body | RF-236 |
| V11 — Inconsistent names | New resume, Create and Create blank resume; two exports named differently; duplicates share a title | RF-237 |
| V13 — Mobile preview is tiny | The page renders about 266 px wide on a phone | RF-238 |

Checked and fine: Delete all local data needs the exact words DELETE ALL; Replace all restore needs an explicit confirmation; forbidden TeX such as write18 is rejected with line numbers; long titles do not overflow on a phone; compile on a phone scrolls the preview into view.

## 14 · Truthful status and silent-corruption guard

**Exit gate:** No screen or document claims a capability the app does not have, and no export silently drops text.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-187 — Report real offline and compiler status | Replace the hard-coded OfflineReadinessIndicator snapshots on Dashboard and Settings with state derived from the service worker and asset cache; remove WASM and offline-ready wording until true (F5). Plan: AUDIT_FIX_PLAN.md, RF-187 | With no service worker or compiler assets, no screen says Offline ready or compiler assets cached; component tests cover ready, not ready and offline states. | RF-186 |
| RF-188 — Block silent character loss in PDF export | Interim guard in the current PDF generator that detects characters it cannot encode, lists them and blocks export; removed when RF-199 replaces the generator (F2). Plan: AUDIT_FIX_PLAN.md, RF-188 | Exporting a resume containing é, € or Sinhala text never produces a PDF with missing characters without a visible, specific message. | RF-187 |
| RF-189 — Remove developer scaffolding from Dashboard | Remove the LaTeX proof-of-concept fixture, the New resume dialog that saves nothing and the capabilities card; keep resume actions reachable. Plan: AUDIT_FIX_PLAN.md, RF-189 | Dashboard shows only user-facing content and every button has a persisted effect; E2E tests updated. | RF-188 |
| RF-190 — Correct capability claims in documentation | Rewrite README status and quick start; correct USER_GUIDE and CHANGELOG claims about WASM compilation, offline use, install, update banner and single-resume backup; add a Known issues section. Plan: AUDIT_FIX_PLAN.md, RF-190 | Every documented capability is reproducible in the built app or listed as a known issue. | RF-189 |

## 15 · Protect user data

**Exit gate:** Typed, imported or custom text survives section switches, saves in other panels and reload.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-191 — Keep unsaved input when another panel saves | Remove revision-keyed form remounts so saving formatting, visibility, order or template does not reset other forms (F4). Plan: AUDIT_FIX_PLAN.md, RF-191 | Type in Contact, toggle section visibility and change template: the typed value remains. | RF-190 |
| RF-192 — Autosave structured editor changes | Feed every structured section into the existing autosave service with debounce, flush on section and route change, visible saving and saved states, and a working unload guard (F4). Plan: AUDIT_FIX_PLAN.md, RF-192 | E2E: type, switch section, navigate away and reload without pressing Save; all values persist; conflict handling still passes. | RF-191 |
| RF-193 — Preserve custom LaTeX drafts | Persist unsaved custom LaTeX as a draft and offer recovery; warn before unload while unpersisted. Plan: AUDIT_FIX_PLAN.md, RF-193 | An edit survives reload or is explicitly discarded by the user; generated mode never overwrites it silently. | RF-192 |
| RF-194 — Keep the open resume through the Editor nav link | Editor navigation returns to the last open resume; with none, show a resume picker or start screen. Plan: AUDIT_FIX_PLAN.md, RF-194 | Open a resume, visit Settings, choose Editor: the same resume opens. | RF-193 |
| RF-195 — Keep unmatched lines in import review | Show each experience, education, project and certification block with its source text and editable fields; carry unassigned lines forward visibly instead of discarding them (F3). Plan: AUDIT_FIX_PLAN.md, RF-195 | Accepting every card never loses a source line; employer, role and institution can be filled in before commit. | RF-194 |
| RF-196 — Suggest unlabeled import fields for confirmation | Deterministic patterns for common unlabeled name, role and company, education, project and certification lines, always marked ambiguous and never applied without confirmation. Plan: AUDIT_FIX_PLAN.md, RF-196 | Fixtures for common layouts produce correct suggestions; Accept unambiguous applies none of them; no facts are invented. | RF-195 |

## 16 · Ship the approved BusyTeX compiler (ADR-0002)

**Exit gate:** The preview and downloaded PDF are compiled from the displayed LaTeX by the engine selected in ADR-0002, under the licensing terms of ADR-0004.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-197 — Complete licensing obligations for BusyTeX distribution | Owner selects an AGPL-3.0-compatible application licence; add LICENSE, NOTICE, third-party notices and a Corresponding Source offer per ADR-0004. Plan: AUDIT_FIX_PLAN.md, RF-197 | Owner approval recorded; required notices ship with the deployed site before any compiler binary does. | RF-196 |
| RF-198 — Publish pinned BusyTeX assets with the site | Fetch the manifest-pinned assets during the build, verify SHA-256, and publish them same-origin without committing binaries to Git. Plan: AUDIT_FIX_PLAN.md, RF-198 | CI fails on hash mismatch; deployed assets load under /ResumeForge/ with CSP unchanged; sizes stay within the recorded budget. | RF-197 |
| RF-199 — Compile preview and export with the BusyTeX worker | Wire the existing compiler adapter, worker lifecycle and job coordinator into the preview; add asset download progress, cancel and timeout; remove the hand-written PDF generator (F1). Plan: AUDIT_FIX_PLAN.md, RF-199 | The PDF comes from the active .tex source; links are clickable; long lines wrap; custom macros and tables render; compile errors show diagnostics. | RF-198 |
| RF-200 — Handle characters pdfLaTeX cannot typeset | Map supported symbols such as ≥ and →, and warn before compile on unsupported scripts such as Sinhala as ADR-0002 requires (F2). Plan: AUDIT_FIX_PLAN.md, RF-200 | Latin-1 and Latin Extended-A names compile intact; unsupported text is named in a warning and never silently removed. | RF-199 |
| RF-201 — Verify formatting settings change real output | Golden-text and layout tests for every template, font, spacing and size; fix 10.5 pt rounding to 11 pt and make Classic and Academic visibly distinct. Plan: AUDIT_FIX_PLAN.md, RF-201 | Each setting measurably changes the compiled PDF or is removed from the UI. | RF-200 |
| RF-202 — Revalidate ATS checks on compiled PDFs | Rerun the ATS rules against real compiler output and make corrective actions name the actual cause. Plan: AUDIT_FIX_PLAN.md, RF-202 | ATS tests pass on compiled fixtures; a lost-character failure does not blame user LaTeX incorrectly. | RF-201 |

## 17 · Working offline PWA

**Exit gate:** After one online visit, a reload with the network off loads the app and compiles a PDF on the deployed site.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-203 — Register the service worker under the base path | Call registration at startup with a relative script URL and scope that work under /ResumeForge/ (F5). Plan: AUDIT_FIX_PLAN.md, RF-203 | A registration exists on the production build served from a subpath. | RF-202 |
| RF-204 — Precache the app shell and compiler assets | Generate the precache list from hashed build output and the compiler manifest, with progress, quota handling and real readiness state. Plan: AUDIT_FIX_PLAN.md, RF-204 | E2E: go offline, reload the page, edit, compile and export successfully. | RF-203 |
| RF-205 — Prompt for safe updates and add install icons | Versioned caches with the existing safe-update flow wired to a banner; add PNG and Apple touch icons. Plan: AUDIT_FIX_PLAN.md, RF-205 | A new deployment updates without interrupting editing or leaving stale assets; install works in Chrome and Edge. | RF-204 |

## 18 · Missing UI, usability, accessibility and performance

**Exit gate:** Every user-facing capability in storage has a UI, and automated accessibility checks report no violations.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-206 — Add resume rename and single-resume backup export | Rename from editor and dashboard; expose the existing single-resume backup builder. Plan: AUDIT_FIX_PLAN.md, RF-206 | Rename persists across reload; a single-resume export restores into an empty profile. | RF-205 |
| RF-207 — Add version history with restore | Snapshot list, comparison and restore on top of the existing version repository. Plan: AUDIT_FIX_PLAN.md, RF-207 | Snapshots are created, listed and restored without losing the current content. | RF-206 |
| RF-208 — Put resumes first on the Dashboard | Resume list at the top with search, sort, local-time timestamps and a first-run empty state. Plan: AUDIT_FIX_PLAN.md, RF-208 | Creating, importing and opening a resume each take one action from the Dashboard. | RF-207 |
| RF-209 — Split the editor into Content, Design and Preview | Tabbed or split layout with a sticky, auto-refreshing preview and collapsible LaTeX and ATS panels; usable at 390 px. Plan: AUDIT_FIX_PLAN.md, RF-209 | Preview stays visible while editing on desktop; section names are not truncated on mobile. | RF-208 |
| RF-210 — Use plain language and recoverable destructive actions | Remove UUID, revision and schema wording from the UI; add undo where an entry is deleted. Plan: AUDIT_FIX_PLAN.md, RF-210 | No internal identifiers are visible; deleted entries can be restored. | RF-209 |
| RF-211 — Give import its own step and show true template previews | Separate import from blank creation; generate template thumbnails from real compiled output. Plan: AUDIT_FIX_PLAN.md, RF-211 | Import is reachable directly and thumbnails match exported PDFs. | RF-210 |
| RF-212 — Fix editor accessibility violations | Make visibility button names contain their visible labels and fix dark-theme editor syntax contrast. Plan: AUDIT_FIX_PLAN.md, RF-212 | axe reports zero violations on every route in light and dark themes. | RF-211 |
| RF-213 — Lazy-load heavy modules | Code-split PDF.js, CodeMirror and secondary routes. Plan: AUDIT_FIX_PLAN.md, RF-213 | Main bundle is under half of the 1.1 MB baseline and offline tests still pass. | RF-212 |
| RF-214 — Sign off post-audit fixes | Regression suites for offline reload, type-navigate-verify, import-then-inspect and PDF text equality; refresh README screenshots, USER_GUIDE, CHANGELOG and release checklist. Plan: AUDIT_FIX_PLAN.md, RF-214 | npm run check and npm run test:e2e pass; the release checklist is completed against the deployed site. | RF-213 |

## 19 · Human-centred usability and worst-case recovery

**Exit gate:** A first-time user, a user with a Word or PDF resume, and a user in a hostile situation (blocked storage, deleted data, small phone, keyboard only) each reach a working resume or a clear next step without losing work.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-215 — Guide people who only have a PDF or Word resume | Explain, next to the upload control, how to copy text out of PDF and Word; accept drag-and-drop; replace the bare Unsupported file message with the reason and the next step (U1). Plan: AUDIT_FIX_PLAN.md, RF-215 | Uploading a .pdf or .docx shows plain steps to copy and paste instead; dropping a .txt onto the page loads it; no instruction mentions internal formats. | RF-214 |
| RF-216 — Normalize pasted Word and PDF text before parsing | Handle ● ○ ▪ bullets, tab-separated lines, non-breaking spaces, smart punctuation and an all-caps name line, keeping the original text in the review (U2). Plan: AUDIT_FIX_PLAN.md, RF-216 | Fixtures copied from Word and PDF resumes yield the name, email, phone and bullets without turning the name into a custom section; no facts are invented. | RF-215 |
| RF-217 — Warn before creating or exporting an empty resume | Confirm when an import commit has no accepted fields; warn on export, compile and .tex when name or all sections are empty (U3). Plan: AUDIT_FIX_PLAN.md, RF-217 | An empty or nameless resume cannot be exported without an explicit, specific confirmation. | RF-216 |
| RF-218 — Show field-level validation with friendly wording | Inline errors beside the field with the limit and an example, focus moved to the first error, counters near limits, hints for phone and email, and a plain message for over-long titles instead of Resume document failed validation (U4). Plan: AUDIT_FIX_PLAN.md, RF-218 | Every rejected field names itself and how to fix it; Contact save with a bad email or a 5000-character name never reports success. | RF-217 |
| RF-219 — Clear stale and contradictory status messages | Show one status line per save, scoped to its panel; remove Saved contact (revision 2) after a Summary failure (U5). Plan: AUDIT_FIX_PLAN.md, RF-219 | A failed save never appears together with a success message from an earlier save; messages clear on the next edit. | RF-218 |
| RF-220 — Make saved resumes distinguishable and deletion recoverable | Unique default titles, template and first-line preview on each card, local-time dates, and a short undo or trash for deleted resumes (U6). Plan: AUDIT_FIX_PLAN.md, RF-220 | Three new resumes can be told apart at a glance; a deleted resume can be restored for at least 10 seconds or from trash. | RF-219 |
| RF-221 — Recover when a resume is missing or deleted elsewhere | Replace the Start blank resume manually screen for an unknown ID with a clear not found message and a Back to dashboard action; when a save fails because another tab deleted the resume, offer Save as new copy (U7). Plan: AUDIT_FIX_PLAN.md, RF-221 | Opening a deleted ID and saving after a cross-tab delete both end in a clear message and a way to keep the typed content. | RF-220 |
| RF-222 — Explain and recover from blocked storage | Plain-language message for private browsing or disabled storage with likely causes and steps, disabled create actions, a download-your-work option, and no Offline ready claim in that state (U8). Plan: AUDIT_FIX_PLAN.md, RF-222 | With IndexedDB unavailable, every screen explains why saving is off and how to continue, with no technical wording. | RF-221 |
| RF-223 — Add data-safety nudges | Request persistent storage with an explanation after the first save, show last backup date on Dashboard and Settings, and remind after 30 days or before large edits when never backed up (U9). Plan: AUDIT_FIX_PLAN.md, RF-223 | A user who has never exported sees one dismissible reminder; persistent storage status is visible without opening Settings. | RF-222 |
| RF-224 — Fix mobile ergonomics | Touch targets of at least 44 px, input text of at least 16 px, section tabs that wrap or show a scroll cue, a sticky Preview shortcut, and a shorter page (U10). Plan: AUDIT_FIX_PLAN.md, RF-224 | On a 390 px phone no control is under 44 px, nothing zooms on focus, and the preview is one tap away. | RF-223 |
| RF-225 — Move focus and announce changes for keyboard and screen-reader users | Focus the page heading on route change, announce save and error status through a live region, and keep a visible focus ring everywhere (U11). Plan: AUDIT_FIX_PLAN.md, RF-225 | After navigation focus is on the new heading; save results are announced; tab order is logical on every route. | RF-224 |
| RF-226 — Make export file names and downloads safe | ASCII-safe names such as name-resume-date.pdf, with a fallback when the title is non-Latin or only symbols, so the browser never saves a file called download (U12). Plan: AUDIT_FIX_PLAN.md, RF-226 | Titles with accents, quotes, slashes, Sinhala or emoji produce a readable, valid file name in Chrome, Edge and Firefox. | RF-225 |
| RF-227 — Guide the first resume | After creating a resume show a short checklist (contact, experience, education, preview, export) with progress and an optional sample resume to explore (U13). Plan: AUDIT_FIX_PLAN.md, RF-227 | A new user sees what to do next at every step and can finish a first export without reading documentation. | RF-226 |
| RF-228 — Sign off human worst-case scenarios | Automated scenarios for Word paste, wrong file types, empty export, blocked storage, quota full, deleted-in-another-tab, 390 px touch targets and keyboard-only flow (U14). Plan: AUDIT_FIX_PLAN.md, RF-228 | All scenarios pass in CI and the release checklist lists them for manual repetition. | RF-227 |

## 20 · Overlooked flows: titles, validation, templates, offline failure, restore and terminology

**Exit gate:** Every screen has a distinct title, no flow ends in a technical error, and each action says which resume it affects and what it changed.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-229 — Set page titles and announce route changes | Set document.title per route and per resume (for example Alpha CV - Editor - ResumeForge); make the editor heading show the resume name (V1). Plan: AUDIT_FIX_PLAN.md, RF-229 | Every route and the 404 screen has a distinct tab title; browser history entries are distinguishable; the editor heading names the open resume. | RF-228 |
| RF-230 — Validate empty and incomplete entries in every section | Require the minimum meaningful fields per entry (institution, employer or role, project name, certification name) with inline messages; stop reporting success for empty entries (V3). Plan: AUDIT_FIX_PLAN.md, RF-230 | Saving an empty Education, Experience, Project or Certification entry is refused with a specific message or the empty entry is dropped with a visible note. | RF-229 |
| RF-231 — Guard in-app navigation while changes are unsaved | Ask before leaving when typed input has not been persisted, covering links, the Back button and route changes; the guard disappears once autosave confirms (V4). Plan: AUDIT_FIX_PLAN.md, RF-231 | Typing in Summary then clicking Dashboard either saves first or asks Leave without saving; nothing typed is lost silently. | RF-230 |
| RF-232 — Make the Templates page say which resume it changes | Add a resume picker or move template choice into the editor only; show the target resume name before applying and navigate or confirm after (V5). Plan: AUDIT_FIX_PLAN.md, RF-232 | With three resumes the user can see and choose which one a template applies to; the result states the resume name and offers Open editor. | RF-231 |
| RF-233 — Handle PDF viewer load failure offline | Preload the PDF viewer chunk with the app shell, and turn a failed dynamic import into a plain message with Retry; update the offline indicator when a dependency fails (V6). Plan: AUDIT_FIX_PLAN.md, RF-233 | With the network off after load, Compile shows either a working PDF or a plain explanation and Retry, never Failed to fetch dynamically imported module. | RF-232 |
| RF-234 — Stop ATS checks passing near-empty resumes | Add a content-sufficiency rule that reports Not enough content to assess before showing Pass, and say what is missing (V7). Plan: AUDIT_FIX_PLAN.md, RF-234 | A resume with only a name and email shows a clear not-enough-content state, not Pass 6. | RF-233 |
| RF-235 — Make custom LaTeX mode explicit in the structured forms | When custom mode is active, show a banner at the top of the form area stating that edits to these fields will not change the PDF, with Return to generated mode and Compare actions (V8). Plan: AUDIT_FIX_PLAN.md, RF-235 | A user editing the form in custom mode is told at the point of editing that the output will not change and how to change that. | RF-234 |
| RF-236 — Rewrite restore and backup wording in plain language | Replace raw parser errors and internal terms with plain explanations, show readable dates, summarise what will change per mode, offer an automatic backup before Replace all, and move focus to the preview (V10). Plan: AUDIT_FIX_PLAN.md, RF-236 | Choosing a wrong or corrupt file explains what is wrong and what a valid file is; every restore mode states exactly what will be added, replaced or erased. | RF-235 |
| RF-237 — Unify terminology and name duplicates clearly | One name per action across screens (Create or New resume, Export backup or Export draft, Open or Editor) and duplicate titles such as Copy of Alpha CV (V11). Plan: AUDIT_FIX_PLAN.md, RF-237 | The same action has the same label everywhere; a duplicated resume is distinguishable from its source. | RF-236 |
| RF-238 — Make the mobile PDF preview readable | Give the preview a full-screen view with pinch zoom and a Fit width default on phones (V13). Plan: AUDIT_FIX_PLAN.md, RF-238 | On a 390 px phone the compiled page is readable without leaving the app. | RF-237 |
| RF-239 — Sign off third-audit scenarios | Automated and manual scenarios for titles, empty entries, unsaved navigation, template target, offline Compile, ATS on empty content, custom-mode notice, restore errors and mobile preview. Plan: AUDIT_FIX_PLAN.md, RF-239 | All scenarios pass in CI and are listed in docs/RELEASE_CHECKLIST.md. | RF-238 |

## 21 · Visual density, header hierarchy, and workspace space utilization

**Exit gate:** Every screen uses desktop and mobile viewport space purposefully with a clean single-row header, right-aligned theme control, compact editor/preview chrome, and zero redundant metadata or overlapping controls.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-240 — Redesign header navigation bar and shell spacing | Move the theme switcher out of the center to a right-aligned utility group, align brand and primary nav cleanly on the left, keep the 390 px mobile header single-row, tighten main shell padding, and refine programmatic h1 focus styling (L1, L2). Plan: AUDIT_FIX_PLAN.md, RF-240 | Desktop header places Brand and Nav left/center-left with Theme on the far right; mobile 390 px header stays single-row (<= 60 px); route navigation focuses h1 without drawing a full-width card box. | RF-239 |
| RF-241 — Compact editor chrome and first-resume checklist | Merge editor title, Rename, save status/timestamp, and Export backup into one compact toolbar; slim the Getting started checklist into a single-row collapsible bar; widen the form column balance so Email/Phone never clip at 1440 px; keep mobile sticky Preview PDF clear of section tabs (L3, L4). Plan: AUDIT_FIX_PLAN.md, RF-241 | Editor top chrome drops under 180 px on desktop; form inputs are visible above the fold on both 1440x900 desktop and 390x844 mobile without clipping or button overlap. | RF-240 |
| RF-242 — Streamline PDF preview pane controls and remove technical clutter | Replace the tall template card and separate auto-refresh row with compact inline preview controls; remove v1.0.0/pdflatex metadata, verbose descriptions, and the misleading [0] badge on Fit width so the compiled PDF dominates the preview pane (L5). Plan: AUDIT_FIX_PLAN.md, RF-242 | On 1440x900 desktop the compiled PDF occupies the majority of the preview pane above the fold with no technical version/engine jargon or [0] keycap noise. | RF-241 |
| RF-243 — Optimize space utilization on Dashboard, Create, Import, Templates, and Settings | Remove redundant Dashboard hero and duplicate nav buttons; merge Dashboard and Settings status banners into slim single-row strips; widen Dashboard (3-col), Templates (4-col, removing duplicate Target label and v1.0.0/pdflatex), Import Review, and Settings to max-w-7xl; narrow Create to max-w-xl; hide paste subheader during Import Review (L6, L7). Plan: AUDIT_FIX_PLAN.md, RF-243 | Every non-editor route uses horizontal space proportionally on 1440 px desktop with no duplicate navigation chrome, redundant status blocks, or awkward empty voids. | RF-242 |
| RF-244 — Visually verify redesigned UI across desktop and mobile | Add Playwright layout and density assertions (single-row header, right-aligned theme toggle, above-the-fold editor inputs and PDF preview, zero mobile overlap), verify axe and mobile ergonomics pass, and update docs/RELEASE_CHECKLIST.md (L8). Plan: AUDIT_FIX_PLAN.md, RF-244 | All automated layout, accessibility, and E2E checks pass in CI and before/after screenshots confirm every Phase 21 finding is resolved. | RF-243 |

## 22 · Re-audit fixes

**Exit gate:** No silent data loss or wrong output remains, user documents match the app, and the release checklist has been run against the deployed site.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-245 — Keep valid edits when a field is invalid | Save valid fields, or mark the form dirty so status and navigation guard cover it (F01). Plan: AUDIT_FIX_PLAN.md, RF-245 | Section switch, navigation, reload and update prompt never drop edits silently; e2e covers each. | RF-244 |
| RF-246 — Confirm and preserve custom LaTeX before regenerating | Confirmation dialog and a restorable copy of the custom source in version history (F02). Plan: AUDIT_FIX_PLAN.md, RF-246 | Cancel keeps the source; after confirming, the source can be restored. | RF-244 |
| RF-247 — Never print the resume title as the person's name | Remove the title fallback from PDF and .tex output (F03). Plan: AUDIT_FIX_PLAN.md, RF-247 | A blank name yields output without the title. | RF-244 |
| RF-248 — Fix phone overflow and the floating Preview button | Wrap long titles; give the Preview button reserved space (F05, F06). Plan: AUDIT_FIX_PLAN.md, RF-248 | No horizontal scroll at 360 and 768 px; no editor control is permanently covered, and each can be scrolled clear of the Preview bar. | RF-244 |
| RF-249 — Remove the false ATS reading-order failure | Sequential anchor matching on whole lines (F07). Plan: AUDIT_FIX_PLAN.md, RF-249 | The sample resume passes; a truly reordered PDF still fails. | RF-244 |
| RF-250 — Bring user documentation up to date | Rewrite stale parts of README, USER_GUIDE and THIRD_PARTY (F08). Plan: AUDIT_FIX_PLAN.md, RF-250 | Each capability statement matches observed behaviour. | RF-245, RF-246, RF-247, RF-248, RF-249 |
| RF-251 — Disclose the compiler download | State the size and let the user choose when to download (F04). Plan: AUDIT_FIX_PLAN.md, RF-251 | No large download starts before it is disclosed. | RF-244 |
| RF-252 — Use plain language for errors and empty states | Rewrite character and LaTeX errors and remove internal terms (F09, F14). Plan: AUDIT_FIX_PLAN.md, RF-252 | No ADR IDs, version strings or internal nouns in the UI. | RF-244 |
| RF-253 — Improve import pairing and keep review state | Better company and role assignment, swap control, unsaved guard (F10, F11). Plan: AUDIT_FIX_PLAN.md, RF-253 | Tab-separated sample maps correctly; leaving warns. | RF-244 |
| RF-254 — Make restore, focus and undo consistent | Overwrite handles overrides and drafts; manage focus; keep undo across routes (F12, F13). Plan: AUDIT_FIX_PLAN.md, RF-254 | Restored resume matches the backup; focus never falls to body after delete. | RF-246 |
| RF-255 — Use multi-line bullet fields | Auto-growing text areas for bullets and descriptions (F15). Plan: AUDIT_FIX_PLAN.md, RF-255 | Full text is visible at 360 px. | RF-244 |
| RF-256 — Fix minor navigation and accessibility issues | Template target, not-found state, forced colours, error focus, chunk errors (F16, F19 to F22). Plan: AUDIT_FIX_PLAN.md, RF-256 | A test covers each item. | RF-244 |
| RF-257 — Close CI and branch protection gaps | Install poppler-utils, smoke-test the production build, document branch protection for the owner (F18). Plan: AUDIT_FIX_PLAN.md, RF-257 | CI installs poppler-utils and fails if the Poppler test is skipped, CI smoke-tests the production build, and the missing branch protection is documented for the owner to enable (an owner setting; not changed here). | RF-244 |
| RF-258 — Harden assets, PDF metadata, headers and budget | Block unverified compiler assets, set PDF metadata, document header limits, put the JS budget waiver to the owner (F17, F23 to F25). Plan: AUDIT_FIX_PLAN.md, RF-258 | A tampered compiler file blocks compile, PDFs carry Title and Author, GitHub Pages header limits are documented, and the pending JS budget waiver is put to the owner with a recommendation (the decision is the owner's). | RF-244 |
| RF-259 — Run the release gate on the deployed site | Complete the RF-214 checklist against the live URL and record owner decisions on waivers. Plan: AUDIT_FIX_PLAN.md, RF-259 | No PENDING or REQUESTED row remains. | RF-250, RF-257 |
| RF-260 — Stop saves racing into a false conflict | Make direct saves and the autosave queue take turns on the resume revision. Plan: AUDIT_FIX_PLAN.md, RF-260 | A draft autosave that comes due during a direct save waits and then succeeds; no conflict is raised. | RF-244 |

## 23 · Improvement round

**Exit gate:** The three new templates, their options, JSON Resume import, plain-text export and the performance, accessibility and release items are done or explicitly waived by the owner, and the release checklist has been run against the deployed site. Detail: [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md).

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-261 — Bring contributor and release docs in line with the repository | Update CONTRIBUTING.md, docs/RELEASE_CHECKLIST.md and docs/USER_GUIDE.md so they describe the repository as it is now. Plan: IMPROVEMENT_PLAN.md, RF-261 | No document says to start at RF-001, says no remote or licence exists, or calls tagging pending while tag v0.1.0 exists; the plan checks pass. | RF-260 |
| RF-262 — Fix Save clicks lost when a blur error moves the button | Make a mouse click on Save work after a field error appears on blur, in every structured form. Plan: IMPROVEMENT_PLAN.md, RF-262 | A Playwright test that focuses an invalid field and then presses and releases the mouse on Save (real coordinates, no Enter key) fails on current main and passes after the fix, for Contact, Summary and Experience. | RF-260 |
| RF-263 — Remove the duplicate LaTeX editor control during editor load | Stop the fallback textarea and the CodeMirror content element from being exposed under the same role and name at the same time. Plan: IMPROVEMENT_PLAN.md, RF-263 | `e2e/rf246-preserve-custom-latex.spec.ts` passes 100 consecutive runs under CPU throttling, and the editor panel never exposes two matching textboxes. | RF-260 |
| RF-264 — Audit the entry bundle and set a headroom policy | Add `tools/bundle-report.mjs` (no new dependency) that lists what is in the entry chunk by size, and write the findings and a headroom policy into docs/PERFORMANCE_BUDGETS.md. Plan: IMPROVEMENT_PLAN.md, RF-264 | The report names the largest entry modules and at least three lazy-load candidates with estimated bytes, and CI prints the remaining entry headroom. [Owner decision] if the audit cannot recover enough room, the owner decides whether to raise the entry limit. | RF-260 |
| RF-265 — Decide how templates and template options are versioned (ADR 0006) | [Owner decision] Write ADR 0006: when `templateVersion` changes, how options are stored, that default options must produce byte-identical LaTeX, and how a new template id is added. Plan: IMPROVEMENT_PLAN.md, RF-265 | The owner approves or amends the ADR; it states the rule for stored documents pinned to an older `templateVersion` and lists every file a new `templateId` touches. | RF-264 |
| RF-266 — Drive template lists from the registry instead of hard-coded counts | Remove hard-coded template lists and counts so adding a template is one registration plus a thumbnail. Plan: IMPROVEMENT_PLAN.md, RF-266 | Tests, the preview tool and the gallery iterate the registry; a stub template added in a test passes only after it is registered and has a thumbnail; golden hashes prove the four existing templates still render byte-identical LaTeX. | RF-265 |
| RF-267 — Make room in the template preview budget | Re-encode the thumbnails (colour-quantised PNG, same 420 px width) so seven templates fit under `maxTemplatePreviewsTotalBytes`. Plan: IMPROVEMENT_PLAN.md, RF-267 | Each preview is no larger than 13,000 B, the generator output is deterministic, all manifest hashes are updated, and the total is within the 98,304 B budget. [Owner decision] only if the images cannot stay legible at that size. | RF-266 |
| RF-268 — Spike: prove the packages and glyphs the new templates need compile | Compile probe documents in the real BusyTeX compiler and record which LaTeX constructs work: `color` palette, itemize length overrides without enumitem, a minimum gap before `\hfill`, `\texttt` technology lines, `\scshape` with sans, a line of Latin Extended characters, and `\DocumentMetadata{tagging=on}` for tagged PDF. Plan: IMPROVEMENT_PLAN.md, RF-268 | `docs/evidence/RF-268.md` lists each construct as PASS or FAIL with the compile log, and the go or no-go for the accent colour option is written down. | RF-266 |
| RF-269 — Add layout hooks to the shared renderer without changing existing output | Add opt-in hooks to `sharedBodyRenderer.ts`: an inline-date entry header with a minimum gap, tight list spacing set with core `\setlength` (no enumitem), and typewriter styling for technology lines. Plan: IMPROVEMENT_PLAN.md, RF-269 | The four existing templates still render byte-identical LaTeX (golden hashes from RF-266), and the new hooks are covered by unit tests. | RF-268 |
| RF-270 — Add the Compact template (dense one-page layout) | Register `compact`: left-aligned header, dates on the same line as the role, tight lists, default 10 pt, 14 mm margins and compact spacing. Plan: IMPROVEMENT_PLAN.md, RF-270 | It passes the regression matrix, a real-compile ATS extraction test on the sample resume (reading order and no merged tokens), has a thumbnail inside the budget, and the Templates page lists it. | RF-267, RF-269 |
| RF-271 — Add the Technical template (skills-first for engineering roles) | Register `technical`: grouped skills block, projects with technology lines and visible link text, typewriter styling for technology names. Plan: IMPROVEMENT_PLAN.md, RF-271 | Same gates as RF-270, plus a test that a 40-item skills category wraps without overflowing the margin and that an empty Projects section leaves no stray heading. | RF-270 |
| RF-272 — Add the Entry-level template (education and projects first) | Register `entry`: centred header, education with grade on the heading line, projects before experience in the recommended order, default 11 pt and normal spacing, `recommendedMaxPages` of 1. Plan: IMPROVEMENT_PLAN.md, RF-272 | Same gates as RF-270, plus the page-length advisory appears for two or more pages on this template only. | RF-271 |
| RF-273 — Help people choose a template and apply its recommended order | Add `bestFor`, `typicalLength`, `density` and `recommendedSectionOrder` to template metadata, show them on the Templates page, add a comparison table to docs/TEMPLATE_GUIDE.md, and add an 'Apply recommended section order' action that records a version snapshot first. Plan: IMPROVEMENT_PLAN.md, RF-273 | Every template shows its guidance in the gallery; applying the order is reversible through version history and never touches hidden sections. | RF-272 |
| RF-274 — Stress every template against option extremes and long content | Extend the regression matrix with option extremes (font 10 and 12 pt, margins 12 and 25 mm, all spacings, A4 and Letter) and long-content scenarios, plus a sampled real-compile ATS check for all seven templates. Plan: IMPROVEMENT_PLAN.md, RF-274 | No template produces clipped text, merged tokens or reordered sections at the extremes; results are recorded in docs/evidence/RF-274.md. | RF-273 |
| RF-275 — Add an accent colour option with a contrast-checked palette | Add an optional `accent` layout field (default none) with a small fixed palette applied only to the name and heading rules. Plan: IMPROVEMENT_PLAN.md, RF-275 | Default output is byte-identical to today; each palette colour has at least 7:1 contrast against white (computed in a test); the PDF text extraction is unchanged with any accent; [Owner decision] if RF-268 found `color` unusable the task is closed as dropped. | RF-274 |
| RF-276 — Show only the options each template supports | Add an options manifest to template metadata and make the Design panel show, clamp and explain only supported options; switching template keeps compatible options and says which were reset. Plan: IMPROVEMENT_PLAN.md, RF-276 | Switching between all seven templates never leaves an invalid combination; a notice names any option that was reset; stored documents from before this change load unchanged. | RF-275 |
| RF-277 — Decide how the resume schema grows (ADR 0007) | [Owner decision] Write ADR 0007 covering additive fields with defaults, adding a standard section key (the document requires every key in `sectionOrder`), backup compatibility, and what an older app does with a newer backup. Plan: IMPROVEMENT_PLAN.md, RF-277 | The owner approves the migration rule; the ADR lists the Dexie, Zod and backup-envelope changes for RF-278 and RF-279. | RF-265 |
| RF-278 — Add a Volunteering and leadership section | Add a structured `volunteer` section (organisation, role, dates, bullets), its form, rendering in all seven templates, the heading alias in the parser, and backup support. Plan: IMPROVEMENT_PLAN.md, RF-278 | Documents saved before this change load with the new section appended to `sectionOrder` and hidden when empty; every template renders it; backup round-trips. | RF-277, RF-274 |
| RF-279 — Add light resume variants for per-job tailoring | Add an optional `variantOf` link and `variantLabel`, a 'Duplicate as variant' action, and grouping on the Dashboard. Plan: IMPROVEMENT_PLAN.md, RF-279 | A variant is a full independent copy; deleting or restoring without the parent leaves a normal standalone resume; backup and restore keep the link when the parent exists and ignore it when it does not. | RF-277 |
| RF-280 — Build an import test corpus and measure the baseline | Add 12 synthetic resumes in common layouts and a harness that scores field-level import accuracy, including wrong-but-unflagged assignments. Plan: IMPROVEMENT_PLAN.md, RF-280 | The harness runs in `npm run test:unit`, the baseline is recorded, and any wrong value that is not marked ambiguous is counted separately and reported. | RF-260 |
| RF-281 — Improve import for common unlabeled experience lines | Recognise lines such as 'Role at Company', 'Role, Company' and 'Role \| Company \| Dates' as suggestions, keeping ambiguity flags so the review screen still asks. Plan: IMPROVEMENT_PLAN.md, RF-281 | On the corpus, correct fields increase over the RF-280 baseline and the count of wrong-but-unflagged values does not increase. | RF-280 |
| RF-282 — Import JSON Resume files | Add a lazy-loaded JSON Resume (schema 1.0.0) importer that maps into the existing review screen. Plan: IMPROVEMENT_PLAN.md, RF-282 | A valid file with basics, work, education, skills, projects, volunteer, languages, certificates and publications imports into the review step; unknown fields are listed, not dropped silently; a malformed file shows a clear error; the entry bundle does not grow. | RF-278, RF-280 |
| RF-283 — Add deterministic writing suggestions beyond duplicates | Add suggestions for mixed bullet endings (period or none), tense that disagrees with the role being past or current (English only, advisory), too many bullets in one role, and very short bullets; make dismissals persist per suggestion. Plan: IMPROVEMENT_PLAN.md, RF-283 | Each rule has a documented false-positive case and can be dismissed; no rule runs on non-Latin text; suggestions never block export. | RF-260 |
| RF-284 — Make full backup honest about history it leaves out | Check what the full backup does when versions exceed the 2,000 cap or the 10 MiB file cap, and make any omission visible before and after download. Plan: IMPROVEMENT_PLAN.md, RF-284 | A workspace with more history than the caps produces a backup that says exactly what it omitted, or the export tells the person to export per resume; a test covers each case. | RF-260 |
| RF-285 — Add restore points before risky actions and a storage view | List every action that can overwrite work (import commit, backup restore, regenerate custom LaTeX, template change), add an automatic restore point where one is missing, and add a Settings storage view with a user-initiated history clean-up. Plan: IMPROVEMENT_PLAN.md, RF-285 | Each risky action can be undone from version history; the storage view shows usage and per-resume version counts; nothing is deleted without confirmation. | RF-284 |
| RF-286 — Export a plain-text version for application forms | Add a lazy-loaded 'Download plain text' that renders visible sections in order from the document (no compiler needed). Plan: IMPROVEMENT_PLAN.md, RF-286 | The .txt follows section order and hidden sections, uses simple headings and `-` bullets, is UTF-8, and round-trips through the importer to the same key fields; the entry bundle does not grow. | RF-278 |
| RF-287 — Default paper size by locale and add print guidance | For new resumes, default to Letter when the browser language region is US, CA or MX, otherwise A4, and add short print guidance next to Download PDF. Plan: IMPROVEMENT_PLAN.md, RF-287 | Existing resumes are never changed; the default is read from `navigator.language` locally and nothing is sent anywhere; the guidance explains printing from a PDF viewer and checking the page size. | RF-260 |
| RF-288 — Spike: test real name and text coverage against the compiler | Compile a table of real-world characters (Latin Extended-A and B, Vietnamese, pinyin, Romanian comma-below letters) and record which render, which fail and which could be fixed with other encodings. Plan: IMPROVEMENT_PLAN.md, RF-288 | `docs/evidence/RF-288.md` and an updated supported-characters list in docs/USER_GUIDE.md and the unsupported-script warning text; each character is PASS or FAIL on a compiled PDF. | RF-268 |
| RF-289 — Add a document language setting for headings and labels | [Owner decision] Add a per-resume language (English, Spanish, French, German, Portuguese) that localises standard section headings, 'Present', month names and fixed labels such as Grade and Technologies. Plan: IMPROVEMENT_PLAN.md, RF-289 | Switching language changes the PDF text and nothing else; every localised string is compiled in a test with accents; a native speaker reviewed each language table. | RF-278, RF-288 |
| RF-290 — Add a date style option | Add `dateStyle` with 'Mon YYYY' (default) and 'MM/YYYY'. Plan: IMPROVEMENT_PLAN.md, RF-290 | Default output is byte-identical; range ends and year-only dates format correctly in both styles and in every language. | RF-289 |
| RF-291 — Spike: decide whether non-Latin and right-to-left scripts are feasible | [Owner decision] Time-boxed investigation of XeTeX or LuaTeX with a font package in the browser compiler for Sinhala, Tamil, Devanagari, Arabic and Hebrew, ending in a go or no-go ADR addendum. Plan: IMPROVEMENT_PLAN.md, RF-291 | The record states what the current bundle lacks (`fontspec.sty`, `bidi.sty` and any non-Latin fonts are absent from the package index), the added download size, the font licences (for example SIL OFL) and the ATS extraction result of a sample; no application code changes. | RF-288 |
| RF-292 — Measure the compiler download, hash and first compile | Record real timings for download, integrity hashing and first compile on desktop and on a CPU-throttled profile, and on a real phone if one is available. Plan: IMPROVEMENT_PLAN.md, RF-292 | `docs/evidence/RF-292.md` has numbers (not estimates) for each step, the method, and the device; today the only statement is 'a second or two, not measured on a slow phone' (RF-258). | RF-260 |
| RF-293 — Verify compiler files once per session instead of on every worker start | Remember a successful verification (keyed to the manifest hash) so a cancelled or restarted compile does not hash 125 MB again, and move the hashing off the main thread. Plan: IMPROVEMENT_PLAN.md, RF-293 | A second compile in the same session performs no full re-hash; a tampered file still blocks compile, as RF-258 requires; the measured saving is recorded. | RF-292 |
| RF-294 — Show byte progress and keep verified files when the download fails | [Owner decision] Report downloaded bytes, store each verified file in a staging cache and promote it only when all are present, so a retry fetches only what is missing; also record the owner's confirmation of the RF-251 'download on first compile or on request' behaviour. Plan: IMPROVEMENT_PLAN.md, RF-294 | A simulated mid-download failure followed by a retry downloads only the missing files; the cache is never half-promoted; peak memory is at most the largest file plus overhead (the largest is `texlive-basic.data` at 88.5 MiB). | RF-293 |
| RF-295 — Spike: how small could the compiler data be? | [Owner decision] Record the exact files read while compiling all seven templates (TeX `-recorder` output) and compute the size of a data package containing only those. Plan: IMPROVEMENT_PLAN.md, RF-295 | `docs/evidence/RF-295.md` gives the file list, the byte total against today's 88.5 MiB data file, the build steps a custom package would need, and the licence and provenance effects; the owner then decides go or no-go. No build pipeline is added in this task. | RF-292 |
| RF-296 — Check storage durability on Safari and iOS and mitigate | Test on a real iPhone and Mac whether browser storage survives a week without use, in a tab and as an installed web app; request persistent storage where supported and adjust the backup reminder. Plan: IMPROVEMENT_PLAN.md, RF-296 | `docs/evidence/RF-296.md` states observed behaviour per device and OS version; the app calls `navigator.storage.persist()` where available and the backup nudge says plainly what is at risk on that browser. | RF-260 |
| RF-297 — Shorten CI by running checks and end-to-end tests in parallel | Split the single `check` job into parallel jobs, shard Playwright, cache the Playwright browsers, and set explicit worker counts. Plan: IMPROVEMENT_PLAN.md, RF-297 | Median wall-clock time drops against a baseline taken from the last 20 runs (the baseline is recorded in the task record); the worst recent run (about 14 minutes against a 15-minute cap) gets real margin; every job stays green three times in a row. [Owner decision] if a job is renamed, the owner must update the required status check. | RF-262, RF-263 |
| RF-298 — Run a Firefox and WebKit smoke subset in CI | Add Firefox and WebKit projects that run only the smoke subset (open, create, edit, compile one PDF, download). Plan: IMPROVEMENT_PLAN.md, RF-298 | The smoke subset passes in both engines or each failure is recorded as a tracked issue; `docs/BROWSER_SUPPORT_MATRIX.md` is updated and says plainly that Playwright WebKit is not Safari. | RF-297 |
| RF-299 — Prepare real-device and screen-reader evidence collection | Write `docs/DEVICE_AND_AT_PASS.md` (scripts, versions, evidence format), a GitHub issue template for device reports using synthetic data, and a short spike on automating NVDA and VoiceOver with Guidepup. Plan: IMPROVEMENT_PLAN.md, RF-299 | A tester can follow the script without help; the spike records whether Guidepup can run in this project's CI and what it cannot cover; [Owner decision] on any paid cloud-device service or accounts. | RF-263 |
| RF-300 — Run the manual device and screen-reader passes and record the evidence | [Owner action] Run the script from RF-299 on real devices and record the results in docs/evidence and docs/BROWSER_SUPPORT_MATRIX.md. Plan: IMPROVEMENT_PLAN.md, RF-300 | Each item on the RF-214 and RF-259 'not tested' list (screen reader, real phone, Safari, Firefox, forced colours) is PASS, FAIL with an issue, or explicitly waived by the owner. | RF-298, RF-299 |
| RF-301 — Define the release policy and show the app version | [Owner decision] Write the versioning policy (app SemVer, separate `templateVersion` and backup `schemaVersion`), add a tag-triggered release workflow that runs the existing release-archive check, and show version and short commit in Settings (lazy chunk). Plan: IMPROVEMENT_PLAN.md, RF-301 | The policy lives in docs/RELEASE.md; a dry-run release on a branch builds the archive and fails if verification fails; the version appears in Settings and not in the entry bundle. | RF-261 |
| RF-302 — Run the Phase 23 release gate on the deployed site | [Owner decision] Re-run the RF-214 checklist on the live URL, update docs and known issues, and propose the next version for the owner to tag. Plan: IMPROVEMENT_PLAN.md, RF-302 | No PENDING or REQUESTED row remains, waivers are recorded by the owner, and the changelog has a release section ready to tag. | RF-276, RF-279, RF-282, RF-283, RF-285, RF-286, RF-287, RF-290, RF-291, RF-294, RF-295, RF-296, RF-300, RF-301 |

## 24 · Workbench space and Create page

**Exit gate:** The editor form and live PDF preview sit higher above the fold on 1440x900 and 390x844, the Create page uses its space purposefully, and low-value helper copy is gone, with privacy, accessibility and bundle constraints intact.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-303 — Reclaim workbench space, compact the editor toolbar and rebuild the Create page | Live-browser UI audit, then: merge the editor title bar and Getting started card into one compact toolbar with an Export menu and a slim auto-hiding checklist; rebuild Create as a two-column page (blank form with starter template, plus quick-start paths); trim verbose helper copy on Dashboard, Import, Editor, Templates and Settings. Plan: user request 2026-12-20. | Editor top chrome is measurably shorter at 1440x900 and 390x844 with the form and PDF preview higher above the fold; Create uses a two-column desktop layout that stacks on mobile; no horizontal overflow at 390 px; axe reports 0 violations; entry bundle stays <= 563,200 B; npm run check and npm run test:e2e pass. | RF-302 |

## 25 · Custom section spacing

**Exit gate:** Spacing can be tuned beyond the three presets, globally and within bounds, without changing the output of any existing resume, and the overrides survive every storage path.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-304 — Customizable spacing between sections, entries and lines | Keep the compact, normal and relaxed presets and add optional bounded spacingOverrides (line spacing, paragraph gap, section gap, entry gap, bullet gap) applied globally across all seven templates, with a Customize disclosure in the Formatting form (slider plus number input, per-control and whole reset), per-template bounds in the manifest, and persistence through backup, restore, versions and variants. Design: docs/adr/0009-custom-spacing-overrides.md. Plan: user request 2026-12-21. | Documents without overrides render byte-identical LaTeX on every template (golden tests); overrides are bounded numbers with deterministic fixed-decimal output and can never inject raw LaTeX; overrides survive backup, restore, version history and duplicate; the form shows validation, reset and keyboard operation, axe reports 0 violations in both themes, no horizontal overflow at 390 px; entry bundle <= 563,200 B; npm run check and npm run test:e2e pass. | RF-303 |

## 26 · Copy declutter

**Exit gate:** Trim verbose helper copy on Dashboard, Import, Settings, Templates and not-found.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-305 — Trim verbose helper copy on Dashboard, Import, Settings, Templates and not-found | Shorten or merge helper paragraphs and remove low-value subtitles on the Dashboard, Import, Settings, Templates and not-found pages. Every privacy and safety disclosure, validation hint and accessible name is kept. | Privacy statements remain visible on Import and Settings; unit, e2e and axe suites pass without weakened assertions; npm run check passes; entry bundle <= 563,200 B. | RF-304 |

## 27 · Page-fit feedback

**Exit gate:** Show page count and fit hint in the Design form.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-306 — Show page count and fit hint in the Design form | Show the compiled page count and a one-page fit hint in the Design form next to spacing and margin controls, using the existing compile result; no new compile pass. | The Design form shows the current page count after a compile and says when no compile exists; tests cover one page, several pages and no compile; axe 0 violations; npm run check passes. | RF-305 |

## 28 · Resume colours

**Exit gate:** Background, body text and heading colour selectors with contrast enforcement.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-307 — Background, body text and heading colour selectors with contrast enforcement | Add optional layout.colors (page background, body text, heading) with curated ATS-safe palettes plus custom hex, applied to the generated LaTeX of all seven templates. Saving is blocked when text and background contrast is below WCAG AA 4.5:1. Design: ADR-0010. | Documents without colours render byte-identical LaTeX; invalid hex and low-contrast pairs are rejected at the schema and in the form; colours persist through backup, restore, versions and duplicate; real compile of every template with a dark background; axe 0 violations; npm run check passes. | RF-306 |

## 29 · Entry bundle headroom

**Exit gate:** Move offline readiness and update banner out of the entry chunk.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-308 — Move offline readiness and update banner out of the entry chunk | Load the offline module, update banner and dashboard offline indicator through dynamic imports after first paint, keeping service worker registration at window load, to recover entry-bundle headroom (budget 563,200 B). No behaviour change. | Entry headroom increases by at least 8,000 B (node tools/bundle-report.mjs --headroom-only); service worker registration, offline setup and the update banner behave as before (existing unit and e2e tests pass; the one offline QA spec gains an online warm-up of the lazily loaded indicator); axe 0 violations; npm run check passes. | RF-307 |

## 30 · CI hygiene

**Exit gate:** Run CI once per change instead of on both push and pull request.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-309 — Run CI once per change instead of on both push and pull request | Limit the CI push trigger to main so a task branch with an open pull request runs the pipeline once (pull_request) instead of twice (push and pull_request). pull_request, workflow_dispatch and the main-only deploy are unchanged; document it in docs/GIT_WORKFLOW.md. | ci.yml parses; push runs only on main; pull_request still runs every job on the PR head; deploy conditions unchanged; the first PR after this merges shows one set of checks, not two; npm run check passes. | RF-308 |

## 31 · Forced colours and hover

**Exit gate:** Forced-colours and hover-state pass.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-310 — Forced-colours and hover-state pass | Make the current page visible in the top navigation under forced colours (aria-current page), give hovered controls a visible outline under forced colours, keep colour swatches showing their colours, and add automated checks for forced colours and hover states. | In forced-colours emulation the current navigation link differs from the others and has an outline, hovered unselected controls get a solid outline, selected and unselected swatches keep their own colour, axe 0 violations; light and dark hover changes a secondary button's background and restores it at rest; the new spec fails without the CSS change; npm run check and the full e2e pass. | RF-309 |

## 32 · Editor header row

**Exit gate:** Keep the editor header on one row on common desktop widths.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-311 — Keep the editor header on one row on common desktop widths | At 1366 to 1799 px and above 1800 px the editor header (title, save status, getting-started checklist, actions) fits on one row: below 1800 px the 'Updated <time>' text moves into the save status tooltip, at 1800 px and above it is shown inline. | Header bar height is under 60 px at 1366, 1440, 1600, 1799, 1920 and 2560 px with the sample resume; the timestamp is visible at 1800 px and above and in the status title below; the full e2e and npm run check pass. | RF-310 |

## 33 · Photo foundation

**Exit gate:** every task below is DONE with a passing evidence record.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-312 — Prove headshot images compile and record ADR-0011 | Compile a JPEG headshot through the bundled BusyTeX with graphicx in a real browser, measure size and time, and write ADR-0011 (photo schema, processing, storage inside the resume, ATS note). | A real-browser compile with an embedded JPEG produces a PDF that contains the image; spike results and limits (max pixels, bytes, time) are recorded; ADR-0011 is Accepted; npm run check passes. | RF-311 |
| RF-313 — Photo data model and in-browser image processing | Add an optional photo to the resume document (JPEG bytes, dimensions, alt text) with strict schema limits, a pure crop, resize and metadata-stripping pipeline (about 400 px square JPEG), and persistence through backup, restore, duplicate, variants and version history. | Schema rejects wrong types and oversize photos; a processed output carries no EXIF; documents without a photo are byte-identical; backup round trip keeps the photo; unit tests cover each rule; npm run check passes. | RF-312 |
| RF-314 — Photo upload, crop and remove UI with ATS note | Add a headshot control (choose file, square crop, preview, remove, alt text) to the editor, off by default, with a short ATS and bias note while a photo is set and a note on templates that ignore photos. | Keyboard and screen-reader operable; axe 0 violations light and dark; no overflow at 390 px; photo never leaves the device; wrong file types and huge files get clear errors; e2e covers add, crop, remove and persistence. | RF-313 |
| RF-315 — Pass the photo to the compiler as a binary asset | Extend the render result and compile request so templates can declare binary assets (photo.jpg) written next to main.tex, with size limits and cancellation unchanged. | Compile request carries assets; source-size and asset-size limits enforced; documents without a photo render identical LaTeX and compile as before; adapter and protocol tests updated; npm run check passes. | RF-313 |

## 34 · New templates

**Exit gate:** every task below is DONE with a passing evidence record.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-316 — Photo header CV template | Add a single-column CV template with a round or square headshot beside the name, registered with a pinned template version, preview image and gallery entry. | Renders and compiles with and without a photo on real BusyTeX; golden hashes and the template matrix cover it; ATS text extraction order is correct; axe clean in the gallery; npm run check passes. | RF-314, RF-315 |
| RF-317 — Photo sidebar CV template | Add a two-column CV template with a sidebar for the headshot, contact details and skills and a main column for experience and education. | Compiles on real BusyTeX with and without a photo; reading order in extracted text is sidebar after main or documented; page-break behaviour checked on a long resume; golden hashes and matrix updated; npm run check passes. | RF-316 |
| RF-318 — Europass-style CV template | Add a structured CV template with a labelled left column and a photo, in the style common in the EU and Asia. | Compiles with and without a photo; all supported sections render; golden hashes and matrix updated; npm run check passes. | RF-317 |
| RF-319 — Two photo-less templates (Executive and Creative) | Add an Executive layout (serif, restrained rules) and a Creative layout (strong accent band, no photo) for variety without ATS risk. | Both compile on real BusyTeX; accent and the RF-307 colours work on both; golden hashes and matrix updated; npm run check passes. | RF-318 |

## 35 · Carry-over improvements

**Exit gate:** every task below is DONE with a passing evidence record.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-320 — Templates page: explicit target resume | Remove the default of the last-opened resume under Apply template to, so a template cannot be applied to the wrong resume by accident. | The control starts with no resume selected when more than one exists and Apply stays disabled until one is chosen; single-resume users are unaffected; e2e covers both; npm run check passes. | RF-311 |
| RF-321 — Section-level spacing and heading-to-content gap | Per-section spacing overrides and a heading gap setting, building on RF-304 global overrides, with its own ADR (schema change). | ADR accepted; strict schema extension with bounds; documents without the field render byte-identical LaTeX across all templates; form, persistence and compile tests; npm run check passes. | RF-311 |

## 36 · Post-1.0.0 QA fixes

**Exit gate:** every task below is DONE with a passing evidence record. Findings come from `docs/qa/QA_REPORT_post_1.0.0.md`.

| ID / task | Deliverable | Acceptance / verification | Depends on |
|---|---|---|---|
| RF-322 — Dashboard card contrast in the dark theme | On the highlighted (last opened) resume card, make the secondary text meet 4.5:1 in dark and light, at every width. | axe colour-contrast is clean for the populated Dashboard at 390 and 1440 px in both themes; unit or e2e test covers it; npm run check passes. | RF-321 |
| RF-323 — Getting-started checklist can be reopened | Give the editor a visible control to show the Getting started checklist again after Hide, and keep the choice across reloads. | Hide then Show works with mouse and keyboard, persists across reload, has an accessible name; e2e and unit tests; npm run check passes. | RF-322 |
| RF-324 — Refresh the user-facing docs after RF-303 to RF-321 | Update USER_GUIDE, TEMPLATE_GUIDE and README, fill the CHANGELOG Unreleased section, and keep the post-1.0.0 QA plan and report in docs/qa. | No statement in the docs contradicts the shipped 12 templates, three photo templates, spacing and colour options; changelog lists every change since 1.0.0; npm run check passes. | RF-323 |
| RF-325 — Narrow-width and no-target polish | Make the Section order list readable at 390 px, and do not show a template card as Selected on the Templates page when there is no target resume. | No truncated section names at 390 px; no Selected state without a target; axe clean; component and e2e tests; npm run check passes. | RF-324 |
| RF-326 — Offline status and non-Latin error wording | Do not say that the connection was lost while caching before the compiler download was started, and show the non-Latin text error once with the offending text or no empty excerpt. | Status text matches the real state in unit tests; the error appears once and never with an empty excerpt; npm run check passes. | RF-325 |
| RF-327 — Low-resolution photo hint | When the chosen photo is smaller than the stored size after cropping, show a non-blocking hint that it may look soft. | Hint appears for small images and not for large ones; announced politely; the photo can still be used; tests; npm run check passes. | RF-326 |
| RF-328 — Bring total JS back under budget and enforce it in CI | Production builds omit zod's unused JSON-Schema converter (about 7 kB gzip) so total dist JS gzip is back under maxJsGzipBytes, and the budget test runs after the build in npm run check, CI and the release workflow. | Fresh build total JS gzip is at most 975000 B; the budget test fails on a deliberately lowered budget; no runtime errors in the production build smoke; npm run check passes. | RF-321 |
| RF-329 — Two tidy header rows between 640 and 1365 px | From 640 px to 1365 px the editor header puts Rename and Export beside the title and the getting-started checklist on its own row; at 1366 px and up it stays one row (QA F-05). | E2E at 768, 1024, 1280 and 1365 px: actions share the title row, the checklist is below, no horizontal overflow; the one-row header at 1366 px is unchanged; npm run check passes. | RF-328 |
| RF-330 — Even gap under headings of list-only sections | Languages, Achievements, Publications and custom sections no longer leave a larger gap under the heading than other sections, in every template; owner-approved in-place output change recorded in ADR-0013 (QA F-06). | Unit tests for the list option and the heading closer; golden hashes for the six affected templates updated on the full synthetic resume only; compiled PDFs compared before and after; npm run check passes. | RF-329 |
| RF-331 — Close the remaining QA findings with evidence | F-12 recorded as not reproducible, F-07 documented as a Photo sidebar limit in the Template guide, and the QA report updated (QA F-07, F-12). | Report status table lists every finding with a disposition; Template guide states the Photo sidebar page-2 behaviour; npm run check passes. | RF-330 |
| RF-332 — QA round 2 plan and report | A full control-by-control QA round after the round-1 fixes, with a plan and a report that classifies every failure. | Report lists coverage, counts from the result log, classified failures and open observations; npm run check passes. | RF-331 |
| RF-333 — ATS check panel spacing | The ATS check panel gets the same padding and gap as the review notes inside its disclosure (owner report from a phone screenshot). | Panel and review notes share one padded container; npm run check passes. | RF-332 |
| RF-334 — QA round 3 layout fixes and footer and header wording | Visible spacing, wrapping, tap-size, duplicate-title and feedback defects from a width-sweep audit are fixed; the AGPL, telemetry and local-only wording is removed from the footer and header. | LaTeX source panel padded; Settings version row wraps; footer links at least 24 px tall; each disclosure shows its title once; checklist Preview and Export steps flash the target pane; npm run check passes. | RF-333 |
| RF-335 — Release 1.1.0 preparation | Version bump to 1.1.0 and a dated changelog section for everything since 1.0.0. | CHANGELOG has a 1.1.0 heading; release archive verification and npm run check pass. | RF-334 |
| RF-336 — Attribution badge | Adds the owner's RR attribution badge at the bottom right, vendored so it works under the CSP and offline. | Lazy chunk, no network request, clears the mobile Preview PDF bar, passes axe; npm run check passes. | RF-335 |
| RF-337 — Badge update and opposite theme | Updates the vendored badge to the latest rr-badge and gives it the opposite colour theme to the app, live. | Badge class flips with the app theme and system scheme; axe sweep and npm run check pass. | RF-336 |

## Execution rules

Use `docs/TASKS.json` as the machine-readable backlog. Use TODO, IN_PROGRESS, BLOCKED or DONE. Every started task must have `docs/evidence/RF-NNN.md` using the mandatory learning-record template. DONE on a task branch requires local acceptance PASS; next-task eligibility requires accepted integration on main. Blocked gates must include honest evidence and next actions. Follow [AGENTS.md](../AGENTS.md), [SKILL.md](../SKILL.md), [development workflow](DEVELOPMENT_WORKFLOW.md), [Git workflow](GIT_WORKFLOW.md) and [task documentation](TASK_DOCUMENTATION.md).
