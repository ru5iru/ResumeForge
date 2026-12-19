# Improvement plan (RF-261 – RF-302)

Source: planning review on 2026-12-19 of `main` at `7d54f65` (the RF-259 merge). This file is a plan, not evidence: nothing here is implemented, no application code changed, and each task still needs its own `docs/evidence/RF-NNN.md` when it starts. The machine-readable backlog is Phase 23 in [TASKS.json](TASKS.json); the task rows are in [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md).

## 1. How to use this plan

- Tasks stay sequential, in ID order, as `AGENTS.md` requires. Dependencies only point backwards.
- Every defect task adds a regression test that fails on current `main` first.
- A task marked **Owner decision** or **Owner action** cannot be finished by an agent alone. Section 12 lists all of them in one place.
- Fixed constraints are not reopened: no backend, accounts, telemetry, AI or cloud storage; no third-party requests at runtime; ATS-readable output; only fonts and packages in the staged BusyTeX bundle; the entry-bundle budget; the meta-CSP limits of GitHub Pages; owner-only settings.

## 2. What was verified, and what was not

| Claim | How it was checked | Result |
|---|---|---|
| 260 tasks, all DONE | Read `docs/TASKS.json` | 259 DONE and one BLOCKED (RF-005, the SwiftLaTeX spike). |
| Roadmap is current | Read `docs/IMPLEMENTATION_ROADMAP.md` | The header said "239 tasks · 21 phases" and the phase index stopped at Phase 20. Fixed in this pull request, together with the Phase 23 rows. |
| Entry JS is about 561.6 kB against 563,200 B | Ran `npm run build` | `index-CRuhwDYt.js` is 561,569 B, so 1,631 B of headroom. |
| Template code is lazy | Searched `dist/assets` for template text | It sits in the `editorStore` chunk, not the entry chunk. A new template id adds only a few bytes to the entry (the `TEMPLATE_IDS` tuple). |
| Preview budget | Listed `public/template-previews` | Four PNGs total 64,800 B against a 98,304 B budget. Three more at about 16 KB would exceed it by about 14.5 KB (RF-267). |
| Fonts and packages in the bundle | Read the package index inside `texlive-basic.js` from the BusyTeX release (2 MB, not the 125 MB bundle) | Embedded text fonts are Latin Modern only. `color`, `geometry`, `hyperref` and `lmodern` are present. `xcolor.sty`, `titlesec`, `enumitem`, `microtype`, `setspace`, `booktabs`, `ragged2e`, `parskip`, `fontspec` and `bidi.sty` are absent. **This is an index reading, not a compile**; RF-268 replaces it with real compiles. |
| Font ids | Read `layout.ts` and the labels | `tgtermes`, `tgheros` and `charter` are legacy ids that map to Latin Modern variants. The labels are honest, but the ids are stored in documents, so renaming needs a migration (not planned). |
| Save click lost on blur | Read `Field.tsx`, the forms and RF-256 §8 | Mechanism inferred from code (error paragraph inserted on blur moves the button). **Not reproduced in a browser.** |
| rf246 race | Read `LatexCodeEditor.tsx` and RF-258 evidence | Confirmed in code: the fallback `<textarea>` and the CodeMirror content share role and label until mount. RF-258 records one failure and passing reruns. |
| rf232 flake | Read RF-254 and RF-256 evidence | RF-254 recorded the flake and deferred it to RF-256; RF-256 shows a passing rerun. The fix itself is not described, so treat it as likely fixed, not proven. |
| Compiler hashing | Read `public/compiler/worker.js`, plus a code-mapping pass over `assetLoader.ts` and `compilerPrecache.ts` | The worker hashes every manifest file on each init, so a restarted worker re-hashes about 125 MB. The precache path also hashes on the main thread. No measured timing exists (RF-258: "not measured on a slow phone"). |
| Release tag | `git ls-remote --tags` | Annotated tag `v0.1.0` exists on the remote and points at `7331399`. RF-155 is DONE; the release checklist still treats tagging as pending. `package.json` says 0.1.0. |
| CI duration | `gh run list` for `ci.yml` | Recent runs took about 6 to 14 minutes. One took about 14 against a 15-minute job cap. |
| Live site | Fetch tool | **Not verified.** The shell cannot reach the site, and the fetch tool returned a cached copy showing only meta tags (referrer, theme colour, viewport). I could not confirm the CSP meta tag, the deployed asset names or the live behaviour. |
| Real devices, screen readers, Safari, Firefox | Not possible here | **Not tested.** Planned in RF-296 to RF-300. |
| Application behaviour in a browser | Not run | I read code and built the bundle; I did not run the app or the test suites other than the three required checks (see the pull request). |

Other drift found: `CONTRIBUTING.md` still says "Start RF-001" and that no remote or licence is configured; `docs/RELEASE_CHECKLIST.md` still calls tagging pending (RF-261).

## 3. Assumptions and the owner's answers

The owner answered one batch of scope questions on 2026-12-19:

| Question | Answer |
|---|---|
| Number of new templates | **3**: Compact, Technical, Entry-level. |
| New export formats | **Plain text plus print guidance.** No DOCX. |
| New import inputs | **JSON Resume only.** No PDF or DOCX import. |
| Per-job tailoring | **Light variants** (a labelled copy with a parent link; no diff or merge). |

Defaults chosen without asking (change any of them by amending the matching task):

- Template names and ids: `compact`, `technical`, `entry`.
- The accent colour is an option from a small fixed palette, never a free picker.
- Document-language support covers five Latin-script languages (English, Spanish, French, German, Portuguese); the app interface stays English.
- Executive and two-page long-form templates are not built (section 5.7).
- JSON Resume export, keyword matching against a job description, DOCX and PDF import are deferred (section 11).
- Work is sequential, one pull request per task.

## 4. Priorities at a glance

| Priority | Why | Tasks |
|---|---|---|
| Do first | Cheap, protects users or unblocks everything else | RF-262, RF-263, RF-264, RF-292, RF-293 |
| Core value | The three templates, their options, import and export the owner chose | RF-265 to RF-276, RF-280 to RF-282, RF-286, RF-287 |
| Worth doing after | Real value, larger or riskier | RF-278, RF-279, RF-283 to RF-285, RF-289, RF-290, RF-294, RF-297, RF-298 |
| Decision spikes | Produce a go or no-go, no feature code | RF-268, RF-288, RF-291, RF-295, RF-296, RF-299 |
| Evidence and release | Closes the open items | RF-261, RF-300 to RF-302 |

## 5. Templates

### 5.1 What recruiters and ATS parsers handle well

The public evidence is thin and mostly from vendors, so it guides design but does not replace the project's own extraction checks on compiled PDFs.

- Jobscan reports that multi-column layouts and complex tables "frequently scramble the parse", recommends one column read top to bottom, and advises avoiding graphics, text boxes and non-standard fonts. Source: [Jobscan on tables and columns](https://www.jobscan.co/blog/resume-tables-columns-ats/). It is a vendor blog.
- Resumap ran one resume through 36 templates and four real parsers. Email and phone survived everywhere; a skill went missing in 8 of 36 templates on one parser and a location was dropped in 5 on another. Two-column layouts parsed when the main column came first in the PDF, and interleaved sidebar text caused failures. The author sells resume templates and the test does not isolate headings, dates or fonts. Source: [Resumap on dev.to](https://dev.to/resumap/we-ran-the-same-resume-through-4-real-ats-parsers-in-36-layouts-same-text-different-parses-3mfc).
- Page length: in a ResumeGo simulation of 482 professionals, two pages were preferred 1.4 times (entry level), 2.6 times (mid-career) and 2.9 times (senior) more often, but this is stated preference. In Jobscan platform data, the shortest entry-level resumes had the highest interview rate (17.9 percent against 2.8 percent for the longest), while for mid-career the second-shortest quartile did best (9.8 percent). Sample sizes are not given. Source: [Jobscan on page length](https://www.jobscan.co/blog/page-length-is-not-what-recruiters-say-they-prefer/).

Conclusions used in this plan: keep everything single column and real text; keep reading order identical to the section order; do not force one page, but give entry-level people a one-page layout and advisory; and keep the PDF extraction checks as the gate for every new template.

### 5.2 Constraints from the code

- All four templates share one body renderer (`sharedBodyRenderer.ts`); they differ mainly in the header and heading style. New templates therefore need new opt-in hooks (RF-269), and the existing four must stay byte-identical.
- Allowed packages today: `fontenc`, `inputenc`, `lmodern`, `geometry`, `hyperref`. Fonts are Latin Modern roman, sans and typewriter only. The pages use `\pagestyle{empty}`.
- Empty sections are skipped for every template (`resolveRenderableSections`). Nothing is shrunk or clipped; overflow flows to the next page and the page-length advisory applies.
- `layout.templateVersion` is checked against the registry, so changing existing output needs a rule (ADR 0006, RF-265).
- A new id touches: `TEMPLATE_IDS` in `core/layout.ts`, `SYNTHETIC_TEMPLATE_PREVIEWS`, `defaultRegistry.ts`, the preview tool, three tests that hard-code four, and the academic special case in `dateAndLengthRule.ts` (RF-266).

### 5.3 The three new templates

| | Compact | Technical | Entry-level |
|---|---|---|---|
| Id | `compact` | `technical` | `entry` |
| Target reader | Experienced people who must fit one page; skimming recruiters | Engineering, data and IT roles; reader scans for stack and projects; keyword screening | Students, new graduates and career changers with under two years of experience |
| Recommended order | Summary, Experience, Skills, Education, Projects, Certifications | Summary, Skills, Experience, Projects, Education, Certifications | Education, Projects, Experience, Skills, Volunteering, Achievements, Languages |
| Header | Name 16 pt bold, left aligned; contact on one line separated by a bar, wrapping if needed | Name in bold sans; contact line with visible profile and portfolio addresses | Centred name 18 pt small caps; contact line |
| Headings | Bold small caps 10.5 pt with a 0.4 pt rule | Bold sans with a rule | Bold small caps with a rule |
| Entry header | Role, company and location on one line; dates right aligned on the same line with a minimum 1 em gap, wrapping to the next line when long | Existing date line under the role (the proven pattern) | Degree first; dates and grade on the meta line |
| Lists and spacing | Item gaps set with core `\setlength`, 1 pt list top gap, 3 pt between entries | Normal list spacing; technology line in typewriter style | Normal spacing |
| Defaults | 10 pt, 14 mm margins, compact spacing | 10.5 pt, 16 mm, normal | 11 pt, 18 mm, normal; `recommendedMaxPages` 1 |
| Empty sections | Skipped, as for every template | Skipped; no projects means no empty heading | Skipped |
| Very long content | Flows to page two with no continuation header; the page-length advisory and the 180-character bullet suggestion apply | A skills category of 40 items wraps inside the margin | Advisory appears at two pages or more |
| Packages and fonts | No new ones | No new ones | No new ones |
| Thumbnail | One PNG at or under 13,000 B (RF-267) | Same | Same |
| Golden test impact | Rows in the regression matrix (four scenarios) plus anchors; added to the poppler interop list | Same | Same |
| ATS risk | Low to medium: same-line dates could extract as one token if the gap collapses. The minimum gap and wrap rule prevent it; the real-compile test must show the date separated by a space | Low: typewriter text is real text; skills are plain comma lists | Low: same patterns as Classic |
| Worth doing? | Yes: the most requested shape and the one most affected by page limits | Yes: skills-first order is the main thing the existing four cannot offer | Yes, but smallest differentiation; keep it cheap |

### 5.4 How a person picks a template

- Template metadata gains `bestFor`, `typicalLength`, `density` and a recommended section order. The Templates page shows them under each thumbnail, and `docs/TEMPLATE_GUIDE.md` gets one comparison table (RF-273).
- 'Apply recommended section order' saves a version snapshot first and never touches hidden sections. The user's `sectionOrder` remains the single truth.
- Previews stay as static thumbnails, now at the same size and density for all seven. Not planned: an interactive questionnaire (section 11).

### 5.5 Template options

- Exists today: page size, font family, font size 10 to 12 pt, margins 12 to 25 mm, spacing, and section order and visibility on the document.
- New: an `accent` colour (RF-275), a per-template options manifest so the Design panel only shows what a template supports (RF-276), a date style (RF-290) and a document language (RF-289).
- Rules that keep output ATS-safe: options are fixed enumerations mapped to allow-listed LaTeX, never raw LaTeX; defaults produce byte-identical output; accent colour applies only to the name and heading rules, never body text or links; every palette colour has at least 7:1 contrast with white (tested); switching templates keeps compatible options and reports what was reset.
- Optional layout fields with defaults need no Dexie migration because `layout` is not an indexed field. An older app version would reject a newer backup (strict schemas), which ADR 0007 must address.

### 5.6 Gates every new template must pass

The regression matrix and thumbnail tests pick up registered templates automatically. A new template must also have: a thumbnail whose manifest hash matches the current sample source, an entry in `tests/pdf-interop-poppler.test.mjs`, a real-compile extraction check for reading order and merged tokens, and a row in `docs/TEMPLATE_GUIDE.md` and `docs/ATS_VALIDATION.md`.

### 5.7 Not building

- **Executive:** the Professional template already describes itself as the executive layout.
- **Two-page long-form:** any template already flows to two pages. A continuation header would add repeated text that some parsers read twice, and the page-length evidence is mixed (section 5.1). Revisit after device evidence.
- **Two columns, sidebars, icons, photos, tables:** these are the layouts the evidence says break parsing.
- **Other typefaces:** only Latin Modern is embedded. Adding fonts is a new licence and bundle change; see RF-291 and RF-295.

## 6. Content and editor

| Idea | Verdict | Reason |
|---|---|---|
| Volunteering and leadership section | Do (RF-278) | Needed by students; a custom section only holds plain lines. Needs a schema rule because every key must appear in `sectionOrder` (RF-277). |
| Interests, References | Drop | Low value for screening; "available on request" adds nothing. |
| Reordering | Keep as is | Buttons, Alt+Arrow keys and drag and drop already exist. Touch drag is not needed because the buttons work on touch. |
| Light variants | Do (RF-279) | Duplicate exists today; add a parent link, a label and grouping. |
| Variant diff and merge | Defer | Large, and not chosen. |
| Better import pairing | Do (RF-280, RF-281) | Experience import only trusts labelled lines today; measure first, then improve while keeping ambiguity flags. |
| JSON Resume import | Do (RF-282) | Open standard, no dependency; schema 1.0.0 has basics, work, education, volunteer, skills, projects, awards, certificates, publications, languages, interests, references and meta, with ISO dates ([schema](https://docs.jsonresume.org/schema)). |
| PDF and DOCX import | Defer | Not chosen. `pdfjs-dist` is already lazy, so PDF import would be the cheaper of the two later; reading order is the quality risk. DOCX needs a new dependency and licence row. |
| More suggestions without AI | Do, carefully (RF-283) | Today: duplicate bullets, reversed dates, mixed date precision, long bullets. Add ending style, tense, bullets per role and short bullets; advisory and dismissible. |
| Live page-fit estimate | Drop | Character counting cannot match LaTeX layout; the compiled page count stays authoritative. |
| General undo and redo | Defer | Text fields already undo, removals have undo, versions exist; a command stack would touch autosave and conflict handling for modest gain. Instead audit restore points (RF-285). |
| History growth | Do (RF-284, RF-285) | Live storage has no version cap I could find, but backups cap at 2,000 versions and 10 MiB. |

## 7. Export and sharing

| Idea | Verdict | Reason |
|---|---|---|
| Plain-text export | Do (RF-286) | Many application forms want pasted text. Built from the document, so it works before the compiler is downloaded. |
| Print | Guidance only (RF-287) | PDF viewers print more reliably than an in-app pipeline; the PDF already carries A4 or Letter. |
| Default paper by locale | Do (RF-287) | New resumes only, read locally from the browser language; Letter for US, CA and MX regions. |
| DOCX | Out of scope | Owner's answer. It would add a second layout path that the compiled-PDF ATS checks do not cover. |
| JSON Resume export | Defer | Cheap once import exists, but not chosen. |
| PDF options | Keep | Title and Author metadata already shipped in RF-258. |
| Backup and restore | Keep, fix honesty (RF-284) | Three restore modes exist; caps must be visible. |
| Encrypted backups | Defer | Previously listed as not scheduled; needs its own threat model. |

## 8. Languages and scripts

- **Works today:** the pdfLaTeX path with T1 and UTF-8 input supports U+0020 to U+007E, U+00A0 to U+00FF and U+0100 to U+017F plus a short list of punctuation and symbols. Names such as Ł, ő, đ and ñ are inside that range. ș (U+0219) and ǎ (U+01CE) are not, and are reported as "Other/Non-Latin". Whether every Extended-A glyph renders on the compiled PDF is unverified (RF-288).
- **Cannot do today:** Sinhala, Tamil, Devanagari, Arabic, Hebrew, Cyrillic, Greek and CJK are detected and warned about; the text stays in the .tex export. There is no right-to-left support and no `fontspec` or `bidi.sty` in the bundle index.
- **Dates and labels:** dates are always "Mon YYYY" with an English "Present"; headings and labels are English constants. A Spanish or French resume gets English headings. RF-289 localises these for five Latin-script languages.
- **Paper size:** A4 and Letter exist; only the default changes (RF-287).
- **Right-to-left and non-Latin:** one time-boxed spike with a go or no-go (RF-291). It is not planned as a feature, because it likely needs a different engine, fonts and licences.

## 9. Accessibility, mobile and performance

- **Open bugs:** RF-262 (Save click) and RF-263 (duplicate editor control, which is also a screen-reader defect).
- **Screen readers and devices:** cannot be automated away. RF-299 prepares scripts and an issue template and checks whether [Guidepup](https://github.com/guidepup/guidepup) (it drives VoiceOver on macOS and NVDA on Windows) is usable in CI; RF-300 is the owner or volunteers running it. Forced colours stay emulation-only until a Windows contrast theme is tried by hand.
- **Browsers:** RF-298 adds a Firefox and WebKit smoke subset. Playwright WebKit is not Safari.
- **125 MB compiler:** measure first (RF-292); stop re-hashing on every worker start (RF-293); add byte progress and keep verified files on failure (RF-294); and evaluate a smaller data package (RF-295). The WebAssembly file would not shrink, so the gain is limited to the data file.
- **Offline:** exists (Phase 17). Real-device offline behaviour is part of RF-300. A storage durability concern on Safari is unverified and tested in RF-296.
- **Bundle budget:** 1,631 B of headroom. Strategy (RF-264): lazy-load every feature, measure the entry chunk in CI output, recover bytes from eager modules before asking to raise the limit.

## 10. Quality and release

- **Flakes:** rf246 is a product defect (RF-263); rf232 was rerun and passed in RF-256 but its fix is not described.
- **CI time:** one serial job with a 15-minute cap; a recent run took about 14 minutes and the local end-to-end run was 13.0 minutes for 141 tests. RF-297 parallelises and shards while keeping a `check` job name for branch protection.
- **Test gaps:** `tests/pdf-interop-poppler.test.mjs` loops over all four templates, and I found no other real-compile test that does. RF-274 adds corner-case compiles for all seven.
- **Release:** tag `v0.1.0` exists; RF-245 to RF-260 are unreleased; there is no version in the app. RF-301 defines the policy and a tag-triggered workflow; tagging stays the owner's. RF-302 is the release gate.
- **Branch protection on `main`:** an owner setting; steps are in `docs/GIT_WORKFLOW.md`.
- **Security headers:** GitHub Pages cannot send them. Moving hosting to get `frame-ancestors` is an owner decision. An in-app anti-framing script is rejected: sandboxed frames can bypass it and it would spend entry budget.

## 11. Deferred and dropped ideas

| Idea | Verdict | Reason |
|---|---|---|
| Executive and two-page templates | Dropped | Section 5.7. |
| Interactive template questionnaire | Dropped | Seven templates fit one comparison table. |
| Free accent colour picker | Dropped | Contrast and print risk; fixed palette instead. |
| Interests and References sections | Dropped | Section 6. |
| Live page-fit estimate | Dropped | Section 6. |
| Print pipeline in the app | Dropped | Section 7. |
| Anti-framing script | Dropped | Section 10. |
| Keyword matching against a job description | Deferred | Needs a scope decision; risks implying an ATS score, which `AGENTS.md` forbids claiming. |
| PDF and DOCX import, DOCX export, JSON Resume export, encrypted backups | Deferred | Not chosen or needs its own design. |
| Variant diff and merge | Deferred | Section 6. |
| General undo and redo | Deferred | Section 6. |
| Right-to-left and non-Latin output | Spike only | RF-291. |
| App interface translation | Deferred | Document language only. |
| Renaming legacy font ids | Deferred | Needs a storage migration for no user benefit. |
| Tagged (accessible) PDF output | Probe only | RF-268 tests whether the bundled compiler accepts it; no feature is planned until the result is known. |

## 12. Owner decisions

| Decision | Task | Recommendation |
|---|---|---|
| Approve ADR 0006 (template versioning and options) | RF-265 | Approve: it keeps stored documents valid. |
| Raise the entry-bundle limit only if the audit falls short | RF-264 | Recover bytes first; raise only by the measured need. |
| Raise the preview budget only if re-encoding fails | RF-267 | Not expected to be needed. |
| Approve ADR 0007 (schema growth) | RF-277 | Approve additive fields with defaults. |
| Drop the accent colour if `color` fails in a real compile | RF-275 | Follow RF-268. |
| Native-speaker review of translations | RF-289 | Required before shipping a language. |
| Licence and size go or no-go for non-Latin fonts and engine | RF-291 | Expect no-go unless there is demand. |
| Confirm that downloading the compiler on first compile or on request (RF-251) is intended | RF-294 | Confirm; record it. |
| Go or no-go on a custom compiler data package | RF-295 | Decide after the measured size. |
| Real iPhone and Mac access | RF-296 | Needed for evidence. |
| Required status-check name if CI jobs change | RF-297 | Keep `check`. |
| Accounts or paid device services, if any | RF-299 | Prefer own devices and volunteers. |
| Real-device and screen-reader passes | RF-300 | Owner or volunteers. |
| Versioning policy and who tags | RF-301 | Tag only from the release workflow after review. |
| Tag, waivers, branch protection | RF-302 | Enable branch protection first. |
| Security headers beyond the meta CSP (hosting change) | none | Outside this plan. |

## 13. Task index

**A. Fixes, hygiene and decisions that unblock the rest**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-261 | Bring contributor and release docs in line with the repository | RF-260 |  |
| RF-262 | Fix Save clicks lost when a blur error moves the button | RF-260 |  |
| RF-263 | Remove the duplicate LaTeX editor control during editor load | RF-260 |  |
| RF-264 | Audit the entry bundle and set a headroom policy | RF-260 | budget decision only if the audit falls short |
| RF-265 | Decide how templates and template options are versioned (ADR 0006) | RF-264 | architecture decision (AGENTS.md rule 'ask for owner approval for architecture changes') |

**B. Templates**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-266 | Drive template lists from the registry instead of hard-coded counts | RF-265 |  |
| RF-267 | Make room in the template preview budget | RF-266 | budget decision only if re-encoding fails |
| RF-268 | Spike: prove the packages and glyphs the new templates need compile | RF-266 |  |
| RF-269 | Add layout hooks to the shared renderer without changing existing output | RF-268 |  |
| RF-270 | Add the Compact template (dense one-page layout) | RF-267, RF-269 |  |
| RF-271 | Add the Technical template (skills-first for engineering roles) | RF-270 |  |
| RF-272 | Add the Entry-level template (education and projects first) | RF-271 |  |
| RF-273 | Help people choose a template and apply its recommended order | RF-272 |  |
| RF-274 | Stress every template against option extremes and long content | RF-273 |  |

**C. Template options**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-275 | Add an accent colour option with a contrast-checked palette | RF-274 | drop decision if RF-268 says no-go |
| RF-276 | Show only the options each template supports | RF-275 |  |

**D. Content, import and editor**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-277 | Decide how the resume schema grows (ADR 0007) | RF-265 | architecture decision |
| RF-278 | Add a Volunteering and leadership section | RF-277, RF-274 |  |
| RF-279 | Add light resume variants for per-job tailoring | RF-277 |  |
| RF-280 | Build an import test corpus and measure the baseline | RF-260 |  |
| RF-281 | Improve import for common unlabeled experience lines | RF-280 |  |
| RF-282 | Import JSON Resume files | RF-278, RF-280 |  |
| RF-283 | Add deterministic writing suggestions beyond duplicates | RF-260 |  |
| RF-284 | Make full backup honest about history it leaves out | RF-260 |  |
| RF-285 | Add restore points before risky actions and a storage view | RF-284 |  |

**E. Export and sharing**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-286 | Export a plain-text version for application forms | RF-278 |  |
| RF-287 | Default paper size by locale and add print guidance | RF-260 |  |

**F. Languages, characters and scripts**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-288 | Spike: test real name and text coverage against the compiler | RF-268 |  |
| RF-289 | Add a document language setting for headings and labels | RF-278, RF-288 | translation review by native speakers |
| RF-290 | Add a date style option | RF-289 |  |
| RF-291 | Spike: decide whether non-Latin and right-to-left scripts are feasible | RF-288 | licence and bundle-size decision |

**G. Performance, offline and mobile**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-292 | Measure the compiler download, hash and first compile | RF-260 |  |
| RF-293 | Verify compiler files once per session instead of on every worker start | RF-292 |  |
| RF-294 | Show byte progress and keep verified files when the download fails | RF-293 | confirm RF-251 behaviour is intended |
| RF-295 | Spike: how small could the compiler data be? | RF-292 | go or no-go on a custom compiler data package |
| RF-296 | Check storage durability on Safari and iOS and mitigate | RF-260 | needs a real iPhone and Mac |

**H. Quality and release**

| ID | Task | Depends on | Owner |
|---|---|---|---|
| RF-297 | Shorten CI by running checks and end-to-end tests in parallel | RF-262, RF-263 | required-check names if any change |
| RF-298 | Run a Firefox and WebKit smoke subset in CI | RF-297 |  |
| RF-299 | Prepare real-device and screen-reader evidence collection | RF-263 | accounts or paid services, if any |
| RF-300 | Run the manual device and screen-reader passes and record the evidence | RF-298, RF-299 | owner or volunteers with devices |
| RF-301 | Define the release policy and show the app version | RF-261 | versioning policy and who may tag |
| RF-302 | Run the Phase 23 release gate on the deployed site | RF-276, RF-279, RF-282, RF-283, RF-285, RF-286, RF-287, RF-290, RF-291, RF-294, RF-295, RF-296, RF-300, RF-301 | tagging, waivers, branch protection |


## 14. Task details

### A. Fixes, hygiene and decisions that unblock the rest

**RF-261 Bring contributor and release docs in line with the repository**
- Depends on: RF-260
- Deliverable: Update CONTRIBUTING.md, docs/RELEASE_CHECKLIST.md and docs/USER_GUIDE.md so they describe the repository as it is now.
- Acceptance: No document says to start at RF-001, says no remote or licence exists, or calls tagging pending while tag v0.1.0 exists; the plan checks pass.
- Files: `CONTRIBUTING.md` line 11, `docs/RELEASE_CHECKLIST.md` (lines 6, 25 and 74 treat RF-155 tagging as pending), `docs/USER_GUIDE.md` known issues.
- Approach: Rewrite only stale sentences. Remote tag `v0.1.0` exists (annotated, points at `7331399`), RF-155 is DONE, but the checklist still treats tagging as pending. Record that branch protection on `main` is still an owner setting.
- Tests: `npm run check:plan`; a grep test in `tests/` that fails on the removed phrases.

**RF-262 Fix Save clicks lost when a blur error moves the button**
- Depends on: RF-260
- Deliverable: Make a mouse click on Save work after a field error appears on blur, in every structured form.
- Acceptance: A Playwright test that focuses an invalid field and then presses and releases the mouse on Save (real coordinates, no Enter key) fails on current main and passes after the fix, for Contact, Summary and Experience.
- Files: `src/components/ui/Field.tsx` (error paragraph at lines 60-64), `ContactForm.tsx`, `SummaryForm.tsx`, `ExperienceDetailForm.tsx`, Skills and Education forms, new `e2e/rf262-save-click-after-blur.spec.ts`.
- Approach: Inferred mechanism (not yet reproduced): `mode: 'onBlur'` validation renders a `role=alert` paragraph, the button moves down between mousedown and mouseup, and the click is lost. Preferred fix: reserve a stable error slot in `Field` so errors never change layout, or move Save into a sticky action bar. Reject saving on mousedown (breaks keyboard and touch semantics). Check the 360 px layout and the floating Preview button from RF-248.
- Tests: The new e2e test, a unit test that `Field` height is the same with and without an error, `axe` still clean.

**RF-263 Remove the duplicate LaTeX editor control during editor load**
- Depends on: RF-260
- Deliverable: Stop the fallback textarea and the CodeMirror content element from being exposed under the same role and name at the same time.
- Acceptance: `e2e/rf246-preserve-custom-latex.spec.ts` passes 100 consecutive runs under CPU throttling, and the editor panel never exposes two matching textboxes.
- Files: `src/components/source/LatexCodeEditor.tsx` (fallback `<textarea>` rendered while `!editorMounted`, same `role` and `aria-label` as the editor), `e2e/rf246-preserve-custom-latex.spec.ts`.
- Approach: The race is real in the code: both elements exist until the mount effect flips `editorMounted`. It is also a small accessibility defect, since a screen reader can find two controls with one name. Hide the fallback from the accessibility tree as soon as CodeMirror starts mounting, or unmount it in the same commit. A different name will not help the test, because Playwright name matching is a substring match.
- Tests: `--repeat-each=100` under CPU throttling; a component test that counts textboxes by name at each lifecycle step.

**RF-264 Audit the entry bundle and set a headroom policy**
- Depends on: RF-260
- Deliverable: Add `tools/bundle-report.mjs` (no new dependency) that lists what is in the entry chunk by size, and write the findings and a headroom policy into docs/PERFORMANCE_BUDGETS.md.
- Acceptance: The report names the largest entry modules and at least three lazy-load candidates with estimated bytes, and CI prints the remaining entry headroom. [Owner decision] if the audit cannot recover enough room, the owner decides whether to raise the entry limit.
- Files: `vite.config.ts`, `src/app/routes.tsx` (Dashboard is eager), `docs/PERFORMANCE_BUDGETS.json`, `tests/performance-budgets.test.mjs`, new `tools/bundle-report.mjs`.
- Approach: Measured today: `index-CRuhwDYt.js` is 561,569 B against 563,200 B, so 1,631 B of headroom. The template modules already sit in a lazy chunk (`editorStore`). New features must either load lazily or ship with a measured budget request. Prefer recovering bytes over raising the limit.
- Tests: Report output is deterministic for a fixed build; a unit test on the headroom calculation.
- Owner: budget decision only if the audit falls short

**RF-265 Decide how templates and template options are versioned (ADR 0006)**
- Depends on: RF-264
- Deliverable: [Owner decision] Write ADR 0006: when `templateVersion` changes, how options are stored, that default options must produce byte-identical LaTeX, and how a new template id is added.
- Acceptance: The owner approves or amends the ADR; it states the rule for stored documents pinned to an older `templateVersion` and lists every file a new `templateId` touches.
- Files: `docs/adr/0006-template-versioning-and-options.md`, `src/modules/core/layout.ts`, `src/modules/templates/templateRegistry.ts`, `docs/TEMPLATE_GUIDE.md`.
- Approach: Today `layout.templateVersion` is checked against the registry, so changing existing template output without a version rule would break stored documents. Proposed rule: options are optional layout fields with defaults, default values leave output byte-identical, and any output change at default options needs a version bump plus a migration note.
- Tests: None (ADR). Acceptance is the owner's review.
- Owner: architecture decision (AGENTS.md rule 'ask for owner approval for architecture changes')

### B. Templates

**RF-266 Drive template lists from the registry instead of hard-coded counts**
- Depends on: RF-265
- Deliverable: Remove hard-coded template lists and counts so adding a template is one registration plus a thumbnail.
- Acceptance: Tests, the preview tool and the gallery iterate the registry; a stub template added in a test passes only after it is registered and has a thumbnail; golden hashes prove the four existing templates still render byte-identical LaTeX.
- Files: `src/modules/core/layout.ts` (`TEMPLATE_IDS`), `src/components/templates/templateGalleryModel.ts` (`SYNTHETIC_TEMPLATE_PREVIEWS`), `TemplateGallery.test.tsx` (expects 4), `overflowHandling.test.ts`, `templateRegressionMatrix.test.ts`, `tools/generate-template-previews.mjs` (line 27), `dateAndLengthRule.ts` (academic special case).
- Approach: Keep `TEMPLATE_IDS` as the schema source, derive everything else from it. Move the academic page-length special case to template metadata (`recommendedMaxPages`).
- Tests: Golden SHA-256 of rendered source for the four templates across the existing four scenarios.

**RF-267 Make room in the template preview budget**
- Depends on: RF-266
- Deliverable: Re-encode the thumbnails (colour-quantised PNG, same 420 px width) so seven templates fit under `maxTemplatePreviewsTotalBytes`.
- Acceptance: Each preview is no larger than 13,000 B, the generator output is deterministic, all manifest hashes are updated, and the total is within the 98,304 B budget. [Owner decision] only if the images cannot stay legible at that size.
- Files: `tools/generate-template-previews.mjs`, `public/template-previews/*`, `docs/PERFORMANCE_BUDGETS.json`, `tests/performance-budgets.test.mjs`.
- Approach: Measured: the four PNGs total 64,800 B (15,873 to 16,985 each) and the budget is 98,304 B, so three more at about 16 KB would be about 14.5 KB over. At 13,000 B each, seven previews are about 91 KB. Try ImageMagick `-colors 16` (needs no new dependency, `convert` is already used). Compare before and after visually.
- Tests: `templatePreviews.test.ts` (valid PNG, size, hash) plus the budget test.
- Owner: budget decision only if re-encoding fails

**RF-268 Spike: prove the packages and glyphs the new templates need compile**
- Depends on: RF-266
- Deliverable: Compile probe documents in the real BusyTeX compiler and record which LaTeX constructs work: `color` palette, itemize length overrides without enumitem, a minimum gap before `\hfill`, `\texttt` technology lines, `\scshape` with sans, a line of Latin Extended characters, and `\DocumentMetadata{tagging=on}` for tagged PDF.
- Acceptance: `docs/evidence/RF-268.md` lists each construct as PASS or FAIL with the compile log, and the go or no-go for the accent colour option is written down.
- Files: New `e2e/rf268-compile-probes.spec.ts` (kept as a regression test), `docs/evidence/RF-268.md`.
- Approach: From the package index of `texlive-basic.js` (read, not compiled): `color`, `geometry`, `hyperref`, `lmodern` are present; `xcolor.sty`, `titlesec`, `enumitem`, `microtype`, `setspace`, `booktabs`, `ragged2e`, `parskip`, `fontspec` and `bidi.sty` are not. Only Latin Modern fonts are embedded. This task replaces that index reading with real compiles.
- Tests: The probe spec compiles each construct and checks `pdftotext` output.

**RF-269 Add layout hooks to the shared renderer without changing existing output**
- Depends on: RF-268
- Deliverable: Add opt-in hooks to `sharedBodyRenderer.ts`: an inline-date entry header with a minimum gap, tight list spacing set with core `\setlength` (no enumitem), and typewriter styling for technology lines.
- Acceptance: The four existing templates still render byte-identical LaTeX (golden hashes from RF-266), and the new hooks are covered by unit tests.
- Files: `src/modules/templates/sharedBodyRenderer.ts`, `bulletRenderer.ts` (its `listOptions` parameter is documented as enumitem options, nothing passes it today, and enumitem is not in the bundle), `layoutPreamble.ts`.
- Approach: Use `Role --- Company\hspace{1em}\hfill Dates`, so a long title wraps the dates to the next line instead of the date running into the company text (a zero-width `\hfill` gap would extract as one word). Note that all templates share one body renderer today, so hooks must default to the current behaviour.
- Tests: Unit tests per hook; the existing regression matrix unchanged.

**RF-270 Add the Compact template (dense one-page layout)**
- Depends on: RF-267, RF-269
- Deliverable: Register `compact`: left-aligned header, dates on the same line as the role, tight lists, default 10 pt, 14 mm margins and compact spacing.
- Acceptance: It passes the regression matrix, a real-compile ATS extraction test on the sample resume (reading order and no merged tokens), has a thumbnail inside the budget, and the Templates page lists it.
- Files: New `src/modules/templates/compactTemplate.ts`, `defaultRegistry.ts`, `layout.ts`, preview assets, `docs/TEMPLATE_GUIDE.md`, `docs/ATS_VALIDATION.md`.
- Approach: See `docs/IMPROVEMENT_PLAN.md` section 5.3 for the full spec. It never shrinks or clips text; if content exceeds one page it flows to page two and the existing page-length advisory applies.
- Tests: Regression matrix rows, golden anchors, `e2e` compile plus extraction, `tests/pdf-interop-poppler.test.mjs` extended with the new id.

**RF-271 Add the Technical template (skills-first for engineering roles)**
- Depends on: RF-270
- Deliverable: Register `technical`: grouped skills block, projects with technology lines and visible link text, typewriter styling for technology names.
- Acceptance: Same gates as RF-270, plus a test that a 40-item skills category wraps without overflowing the margin and that an empty Projects section leaves no stray heading.
- Files: New `technicalTemplate.ts`, registry, preview assets, docs.
- Approach: Section order stays the user's; the template supplies a recommended order (RF-273) instead of forcing one. See plan section 5.3.
- Tests: Regression matrix, e2e extraction, skills overflow unit test.

**RF-272 Add the Entry-level template (education and projects first)**
- Depends on: RF-271
- Deliverable: Register `entry`: centred header, education with grade on the heading line, projects before experience in the recommended order, default 11 pt and normal spacing, `recommendedMaxPages` of 1.
- Acceptance: Same gates as RF-270, plus the page-length advisory appears for two or more pages on this template only.
- Files: New `entryTemplate.ts`, registry, `dateAndLengthRule.ts` (reads `recommendedMaxPages`), preview assets, docs.
- Approach: Jobscan platform data (vendor data, unknown sample size) shows the shortest entry-level resumes with the highest interview rate, so the template targets one page without forcing it.
- Tests: Regression matrix, e2e extraction, advisory unit test.

**RF-273 Help people choose a template and apply its recommended order**
- Depends on: RF-272
- Deliverable: Add `bestFor`, `typicalLength`, `density` and `recommendedSectionOrder` to template metadata, show them on the Templates page, add a comparison table to docs/TEMPLATE_GUIDE.md, and add an 'Apply recommended section order' action that records a version snapshot first.
- Acceptance: Every template shows its guidance in the gallery; applying the order is reversible through version history and never touches hidden sections.
- Files: `templateRegistry.ts` metadata, `TemplateGallery.tsx`, `SectionOrderControls.tsx`, `docs/TEMPLATE_GUIDE.md`.
- Approach: No interactive wizard (deferred, see plan section 11). Keep the user's `sectionOrder` as the single truth; the template only suggests.
- Tests: Component tests; e2e that apply then restore returns the original order.

**RF-274 Stress every template against option extremes and long content**
- Depends on: RF-273
- Deliverable: Extend the regression matrix with option extremes (font 10 and 12 pt, margins 12 and 25 mm, all spacings, A4 and Letter) and long-content scenarios, plus a sampled real-compile ATS check for all seven templates.
- Acceptance: No template produces clipped text, merged tokens or reordered sections at the extremes; results are recorded in docs/evidence/RF-274.md.
- Files: `templateRegressionMatrix.test.ts`, `templateTestFixture.ts`, new `e2e/rf274-template-extremes.spec.ts`, `tests/pdf-interop-poppler.test.mjs`.
- Approach: Render-level tests run on every template and scenario; real compiles run only for the corner cases, to protect CI time.
- Tests: As above; the CI time delta is reported in the evidence record.

### C. Template options

**RF-275 Add an accent colour option with a contrast-checked palette**
- Depends on: RF-274
- Deliverable: Add an optional `accent` layout field (default none) with a small fixed palette applied only to the name and heading rules.
- Acceptance: Default output is byte-identical to today; each palette colour has at least 7:1 contrast against white (computed in a test); the PDF text extraction is unchanged with any accent; [Owner decision] if RF-268 found `color` unusable the task is closed as dropped.
- Files: `src/modules/core/layout.ts`, `layoutPreamble.ts`, the Design panel, `docs/TEMPLATE_GUIDE.md`.
- Approach: Use `\definecolor` from the `color` package (the `xcolor` HTML model is not in the bundle). Never colour body text or links. No free colour picker: arbitrary colours could fail contrast and print poorly. Optional layout fields with defaults need no Dexie migration because `layout` is not indexed.
- Tests: Contrast unit test, golden default-output hashes, extraction test with each accent.
- Owner: drop decision if RF-268 says no-go

**RF-276 Show only the options each template supports**
- Depends on: RF-275
- Deliverable: Add an options manifest to template metadata and make the Design panel show, clamp and explain only supported options; switching template keeps compatible options and says which were reset.
- Acceptance: Switching between all seven templates never leaves an invalid combination; a notice names any option that was reset; stored documents from before this change load unchanged.
- Files: `templateRegistry.ts`, the Design panel components, `layout.ts`.
- Approach: Template-specific safe ranges (for example Compact keeps font between 10 and 11 pt by default but allows the full bounds) are guidance, not hard limits, except where output would break.
- Tests: Component tests for every template pair; round-trip test of an old stored document.

### D. Content, import and editor

**RF-277 Decide how the resume schema grows (ADR 0007)**
- Depends on: RF-265
- Deliverable: [Owner decision] Write ADR 0007 covering additive fields with defaults, adding a standard section key (the document requires every key in `sectionOrder`), backup compatibility, and what an older app does with a newer backup.
- Acceptance: The owner approves the migration rule; the ADR lists the Dexie, Zod and backup-envelope changes for RF-278 and RF-279.
- Files: `docs/adr/0007-schema-evolution.md`, `src/modules/core/resume.ts` (`superRefine` on `sectionOrder`), `src/modules/storage/migrations.ts`, `src/modules/backup/backupEnvelope.ts`.
- Approach: Today `ResumeDocument` and `LayoutSettings` are strict and `schemaVersion` is the literal 1, so an old app rejects any backup carrying a new field. Decide whether that is acceptable (the app updates itself) or whether to add a version bump.
- Tests: None (ADR).
- Owner: architecture decision

**RF-278 Add a Volunteering and leadership section**
- Depends on: RF-277, RF-274
- Deliverable: Add a structured `volunteer` section (organisation, role, dates, bullets), its form, rendering in all seven templates, the heading alias in the parser, and backup support.
- Acceptance: Documents saved before this change load with the new section appended to `sectionOrder` and hidden when empty; every template renders it; backup round-trips.
- Files: `resume.ts`, `layout` order defaults, `src/modules/templates/sectionRenderer.ts`, `src/modules/parser/headings.ts`, editor forms, `migrations.ts`.
- Approach: Chosen because students and career changers need it and a custom section only holds plain lines. Interests and References are not added (plan section 11).
- Tests: Migration fixture of an old document, regression matrix rows, parser heading test, restore test.

**RF-279 Add light resume variants for per-job tailoring**
- Depends on: RF-277
- Deliverable: Add an optional `variantOf` link and `variantLabel`, a 'Duplicate as variant' action, and grouping on the Dashboard.
- Acceptance: A variant is a full independent copy; deleting or restoring without the parent leaves a normal standalone resume; backup and restore keep the link when the parent exists and ignore it when it does not.
- Files: `resume.ts`, `src/modules/storage/resumeRepository.ts` (`duplicate`), Dashboard components, `singleResumeExport.ts`, `restorePreview.ts`.
- Approach: No diff or merge in this task (deferred). Hidden sections already live on each document, so per-variant visibility needs no new model.
- Tests: Repository tests for duplicate, delete-parent and restore-without-parent; e2e for the Dashboard flow.

**RF-280 Build an import test corpus and measure the baseline**
- Depends on: RF-260
- Deliverable: Add 12 synthetic resumes in common layouts and a harness that scores field-level import accuracy, including wrong-but-unflagged assignments.
- Acceptance: The harness runs in `npm run test:unit`, the baseline is recorded, and any wrong value that is not marked ambiguous is counted separately and reported.
- Files: New `fixtures/import-corpus/*`, `src/modules/parser/importAccuracy.test.ts`, `docs/evidence/RF-280.md`.
- Approach: Synthetic data only, never real resumes. Today the experience extractor takes company and role only from labels (`Company:`, `Role:`), so unlabeled input goes to `unparsedLines` and relies on ambiguous suggestions.
- Tests: The harness is the test.

**RF-281 Improve import for common unlabeled experience lines**
- Depends on: RF-280
- Deliverable: Recognise lines such as 'Role at Company', 'Role, Company' and 'Role | Company | Dates' as suggestions, keeping ambiguity flags so the review screen still asks.
- Acceptance: On the corpus, correct fields increase over the RF-280 baseline and the count of wrong-but-unflagged values does not increase.
- Files: `src/modules/parser/experienceExtractor.ts`, `unlabeledSuggestions.ts`, `ImportReviewScreen.tsx`.
- Approach: AGENTS.md says to preserve ambiguous input for review, so these stay suggestions, never silent assignments.
- Tests: The harness from RF-280 plus targeted unit tests.

**RF-282 Import JSON Resume files**
- Depends on: RF-278, RF-280
- Deliverable: Add a lazy-loaded JSON Resume (schema 1.0.0) importer that maps into the existing review screen.
- Acceptance: A valid file with basics, work, education, skills, projects, volunteer, languages, certificates and publications imports into the review step; unknown fields are listed, not dropped silently; a malformed file shows a clear error; the entry bundle does not grow.
- Files: New `src/modules/import/jsonResume.ts` (dynamic import), `TxtFileUpload.tsx`, `docs/USER_GUIDE.md`, a mapping table in `docs/DATA_MODEL.md`.
- Approach: Validate with Zod, cap size at the existing 512 KiB limit, treat all strings as untrusted. Dates are ISO 8601 (YYYY, YYYY-MM or YYYY-MM-DD) with an empty end date meaning ongoing.
- Tests: Fixture files from the JSON Resume sample set (synthetic), negative cases, bundle budget test.

**RF-283 Add deterministic writing suggestions beyond duplicates**
- Depends on: RF-260
- Deliverable: Add suggestions for mixed bullet endings (period or none), tense that disagrees with the role being past or current (English only, advisory), too many bullets in one role, and very short bullets; make dismissals persist per suggestion.
- Acceptance: Each rule has a documented false-positive case and can be dismissed; no rule runs on non-Latin text; suggestions never block export.
- Files: `src/components/editor/deterministicSuggestions.ts`, `SuggestionsPanel.tsx`.
- Approach: Existing rules cover duplicate bullets, reversed dates, mixed date precision and bullets over 180 characters. A live page-fit estimate is not planned: character counting cannot match LaTeX layout, so the compiled page count stays the source of truth.
- Tests: Unit tests with positive and negative sentences; dismissal persistence test.

**RF-284 Make full backup honest about history it leaves out**
- Depends on: RF-260
- Deliverable: Check what the full backup does when versions exceed the 2,000 cap or the 10 MiB file cap, and make any omission visible before and after download.
- Acceptance: A workspace with more history than the caps produces a backup that says exactly what it omitted, or the export tells the person to export per resume; a test covers each case.
- Files: `src/modules/backup/fullBackupExport.ts` (lines 100-170), `backupEnvelope.ts` (`MAX_BACKUP_BYTES`, array caps), `docs/DATA_MODEL.md` ('never silently prune').
- Approach: Live storage has no version cap that I could find, so history can outgrow what a backup can hold. I did not read every line of `versionRepository.ts`, so confirm that first.
- Tests: Synthetic workspace over each cap; assertion on the warning text and counts.

**RF-285 Add restore points before risky actions and a storage view**
- Depends on: RF-284
- Deliverable: List every action that can overwrite work (import commit, backup restore, regenerate custom LaTeX, template change), add an automatic restore point where one is missing, and add a Settings storage view with a user-initiated history clean-up.
- Acceptance: Each risky action can be undone from version history; the storage view shows usage and per-resume version counts; nothing is deleted without confirmation.
- Files: `src/modules/storage/versionRepository.ts`, `commitReviewedImport.ts`, `transactionalRestore.ts`, Settings page.
- Approach: General undo and redo across all forms is deferred: browser text-field undo works, removal undo exists, and a global command stack would touch autosave and conflict handling (RF-260) for modest gain.
- Tests: e2e per risky action, storage meter test using a mocked estimate.

### E. Export and sharing

**RF-286 Export a plain-text version for application forms**
- Depends on: RF-278
- Deliverable: Add a lazy-loaded 'Download plain text' that renders visible sections in order from the document (no compiler needed).
- Acceptance: The .txt follows section order and hidden sections, uses simple headings and `-` bullets, is UTF-8, and round-trips through the importer to the same key fields; the entry bundle does not grow.
- Files: New `src/modules/export/plainTextExport.ts`, `export/index.ts`, download UI, `docs/USER_GUIDE.md`.
- Approach: Built from the document rather than from PDF extraction so it works before the 125 MB compiler is downloaded. The ATS check on the compiled PDF stays the evidence for the PDF.
- Tests: Golden text per fixture, round-trip test through the parser, filename test using the existing sanitiser.

**RF-287 Default paper size by locale and add print guidance**
- Depends on: RF-260
- Deliverable: For new resumes, default to Letter when the browser language region is US, CA or MX, otherwise A4, and add short print guidance next to Download PDF.
- Acceptance: Existing resumes are never changed; the default is read from `navigator.language` locally and nothing is sent anywhere; the guidance explains printing from a PDF viewer and checking the page size.
- Files: `resumeRepository.ts` (create), `layout.ts` defaults, export panel, `docs/USER_GUIDE.md`.
- Approach: A built-in print pipeline is not planned: PDF viewers print more reliably and the PDF already carries the page size.
- Tests: Unit test of the locale mapping; component test of the guidance.

### F. Languages, characters and scripts

**RF-288 Spike: test real name and text coverage against the compiler**
- Depends on: RF-268
- Deliverable: Compile a table of real-world characters (Latin Extended-A and B, Vietnamese, pinyin, Romanian comma-below letters) and record which render, which fail and which could be fixed with other encodings.
- Acceptance: `docs/evidence/RF-288.md` and an updated supported-characters list in docs/USER_GUIDE.md and the unsupported-script warning text; each character is PASS or FAIL on a compiled PDF.
- Files: `src/modules/templates/scriptScope.ts` (supported ranges are U+0020-007E, U+00A0-00FF, U+0100-017F plus a short list), `layoutPreamble.ts`, new probe e2e.
- Approach: By code reading: Ł, ő, đ and ñ are inside the range; ș (U+0219) and ǎ (U+01CE) are outside it and reported as 'Other/Non-Latin'. I did not confirm that every Extended-A glyph actually renders.
- Tests: The probe spec.

**RF-289 Add a document language setting for headings and labels**
- Depends on: RF-278, RF-288
- Deliverable: [Owner decision] Add a per-resume language (English, Spanish, French, German, Portuguese) that localises standard section headings, 'Present', month names and fixed labels such as Grade and Technologies.
- Acceptance: Switching language changes the PDF text and nothing else; every localised string is compiled in a test with accents; a native speaker reviewed each language table.
- Files: `sectionRenderer.ts` (`STANDARD_SECTION_HEADINGS`), `src/modules/core/dates.ts` (`MONTH_ABBREVIATIONS`, hard-coded 'Present'), `sharedBodyRenderer.ts`, layout field with default `en`.
- Approach: App interface language is not part of this task. Hyphenation for non-English text depends on what the bundled format contains; check that in RF-288 and document it rather than adding babel blindly.
- Tests: Regression matrix per language, compile test with accented headings, migration default test.
- Owner: translation review by native speakers

**RF-290 Add a date style option**
- Depends on: RF-289
- Deliverable: Add `dateStyle` with 'Mon YYYY' (default) and 'MM/YYYY'.
- Acceptance: Default output is byte-identical; range ends and year-only dates format correctly in both styles and in every language.
- Files: `src/modules/core/dates.ts`, `dateFormatter.ts`, layout field.
- Approach: Small, but dates are the field ATS parsers most often mishandle, so keep both styles unambiguous and consistent within a document.
- Tests: Unit tests over partial dates and ranges.

**RF-291 Spike: decide whether non-Latin and right-to-left scripts are feasible**
- Depends on: RF-288
- Deliverable: [Owner decision] Time-boxed investigation of XeTeX or LuaTeX with a font package in the browser compiler for Sinhala, Tamil, Devanagari, Arabic and Hebrew, ending in a go or no-go ADR addendum.
- Acceptance: The record states what the current bundle lacks (`fontspec.sty`, `bidi.sty` and any non-Latin fonts are absent from the package index), the added download size, the font licences (for example SIL OFL) and the ATS extraction result of a sample; no application code changes.
- Files: `docs/adr/0002-compiler-selection.md` addendum, `docs/adr/0004-compiler-licensing.md`, `docs/THIRD_PARTY.md`, `docs/evidence/RF-291.md`.
- Approach: Today these scripts are detected and reported, and the text stays in the .tex export. Any new font or package is a new licence and needs an explicit owner approval.
- Tests: None. The evidence record is the deliverable.
- Owner: licence and bundle-size decision

### G. Performance, offline and mobile

**RF-292 Measure the compiler download, hash and first compile**
- Depends on: RF-260
- Deliverable: Record real timings for download, integrity hashing and first compile on desktop and on a CPU-throttled profile, and on a real phone if one is available.
- Acceptance: `docs/evidence/RF-292.md` has numbers (not estimates) for each step, the method, and the device; today the only statement is 'a second or two, not measured on a slow phone' (RF-258).
- Files: `src/modules/compiler/assetLoader.ts`, `compilerPrecache.ts`, `public/compiler/worker.js`, a Playwright CDP CPU-throttling script.
- Approach: No telemetry: measure in tests and by hand only. Note that the page hashes all assets in the precache path (main thread, `arrayBuffer()` then `crypto.subtle.digest`) and the worker hashes all of them again on every init.
- Tests: A repeatable script is committed with the evidence.

**RF-293 Verify compiler files once per session instead of on every worker start**
- Depends on: RF-292
- Deliverable: Remember a successful verification (keyed to the manifest hash) so a cancelled or restarted compile does not hash 125 MB again, and move the hashing off the main thread.
- Acceptance: A second compile in the same session performs no full re-hash; a tampered file still blocks compile, as RF-258 requires; the measured saving is recorded.
- Files: `public/compiler/worker.js` (`verifyCompilerFiles`, runs on each init), `assetLoader.ts`, `compilerPrecache.ts`.
- Approach: The worker comment says the verified files are then re-fetched from the browser cache, which is a trust assumption already documented; keep it documented. Do not weaken verify-on-write.
- Tests: Tamper test unchanged; new test that counts digest calls across two compiles.

**RF-294 Show byte progress and keep verified files when the download fails**
- Depends on: RF-293
- Deliverable: [Owner decision] Report downloaded bytes, store each verified file in a staging cache and promote it only when all are present, so a retry fetches only what is missing; also record the owner's confirmation of the RF-251 'download on first compile or on request' behaviour.
- Acceptance: A simulated mid-download failure followed by a retry downloads only the missing files; the cache is never half-promoted; peak memory is at most the largest file plus overhead (the largest is `texlive-basic.data` at 88.5 MiB).
- Files: `compilerDownload.ts`, `compilerPrecache.ts`, `offlineReadinessProbe.ts`, offline status strip.
- Approach: Today a failure cleans up and restarts from zero and progress is a file count only. RF-251's evidence says it was not tried on a metered connection or a real phone.
- Tests: Playwright with a throttled and a failing route; unit tests for promotion.
- Owner: confirm RF-251 behaviour is intended

**RF-295 Spike: how small could the compiler data be?**
- Depends on: RF-292
- Deliverable: [Owner decision] Record the exact files read while compiling all seven templates (TeX `-recorder` output) and compute the size of a data package containing only those.
- Acceptance: `docs/evidence/RF-295.md` gives the file list, the byte total against today's 88.5 MiB data file, the build steps a custom package would need, and the licence and provenance effects; the owner then decides go or no-go. No build pipeline is added in this task.
- Files: `experiments/compiler/busytex/manifest.json`, `tools/stage-busytex-assets.mjs`, `docs/THIRD_PARTY.md`.
- Approach: The WebAssembly file (about 31 MiB) would not shrink, so the gain is limited to the data package. A custom build changes what the project redistributes and what ADR 0004 covers.
- Tests: None. The evidence record is the deliverable.
- Owner: go or no-go on a custom compiler data package

**RF-296 Check storage durability on Safari and iOS and mitigate**
- Depends on: RF-260
- Deliverable: Test on a real iPhone and Mac whether browser storage survives a week without use, in a tab and as an installed web app; request persistent storage where supported and adjust the backup reminder.
- Acceptance: `docs/evidence/RF-296.md` states observed behaviour per device and OS version; the app calls `navigator.storage.persist()` where available and the backup nudge says plainly what is at risk on that browser.
- Files: `src/modules/storage/dataSafetyNudges.ts`, Settings, `docs/SECURITY_PRIVACY.md`.
- Approach: Unverified concern: WebKit has been reported to cap script-writable storage at seven days without interaction for sites that are not installed ([The Register](https://www.theregister.com/2020/03/26/apple_relax_were_not_totally/), [Apple developer forum thread](https://developer.apple.com/forums/thread/710157)). I could not confirm current behaviour, so this task checks it on a device instead of assuming.
- Tests: Manual on real devices; a unit test for the persist request and the nudge text.
- Owner: needs a real iPhone and Mac

### H. Quality and release

**RF-297 Shorten CI by running checks and end-to-end tests in parallel**
- Depends on: RF-262, RF-263
- Deliverable: Split the single `check` job into parallel jobs, shard Playwright, cache the Playwright browsers, and set explicit worker counts.
- Acceptance: Median wall-clock time drops against a baseline taken from the last 20 runs (the baseline is recorded in the task record); the worst recent run (about 14 minutes against a 15-minute cap) gets real margin; every job stays green three times in a row. [Owner decision] if a job is renamed, the owner must update the required status check.
- Files: `.github/workflows/ci.yml`, `playwright.config.ts`, `playwright.smoke.config.ts`.
- Approach: Recent runs on `main` took roughly 6 to 14 minutes (`gh run list`); local `test:e2e` took 13.0 minutes for 141 tests (RF-251). Keep a final aggregate job named `check` so branch protection stays valid.
- Tests: CI itself, plus a note of before and after timings.
- Owner: required-check names if any change

**RF-298 Run a Firefox and WebKit smoke subset in CI**
- Depends on: RF-297
- Deliverable: Add Firefox and WebKit projects that run only the smoke subset (open, create, edit, compile one PDF, download).
- Acceptance: The smoke subset passes in both engines or each failure is recorded as a tracked issue; `docs/BROWSER_SUPPORT_MATRIX.md` is updated and says plainly that Playwright WebKit is not Safari.
- Files: `playwright.smoke.config.ts`, `.github/workflows/ci.yml`, `docs/BROWSER_SUPPORT_MATRIX.md`.
- Approach: The matrix currently says the Firefox binary is not provisioned and no macOS runner exists. Playwright can install Firefox and WebKit on Ubuntu runners, which closes part of the gap but is not real Safari.
- Tests: CI.

**RF-299 Prepare real-device and screen-reader evidence collection**
- Depends on: RF-263
- Deliverable: Write `docs/DEVICE_AND_AT_PASS.md` (scripts, versions, evidence format), a GitHub issue template for device reports using synthetic data, and a short spike on automating NVDA and VoiceOver with Guidepup.
- Acceptance: A tester can follow the script without help; the spike records whether Guidepup can run in this project's CI and what it cannot cover; [Owner decision] on any paid cloud-device service or accounts.
- Files: New `docs/DEVICE_AND_AT_PASS.md`, `.github/ISSUE_TEMPLATE/device-report.yml`, `docs/evidence/RF-299.md`.
- Approach: Targets: NVDA with Firefox and Chrome on Windows, VoiceOver with Safari on macOS and iOS, TalkBack with Chrome on Android, plus Windows contrast themes. [Guidepup](https://github.com/guidepup/guidepup) drives VoiceOver and NVDA, but it does not replace a human judging whether the experience is usable.
- Tests: Dry run of the script by someone who did not write it.
- Owner: accounts or paid services, if any

**RF-300 Run the manual device and screen-reader passes and record the evidence**
- Depends on: RF-298, RF-299
- Deliverable: [Owner action] Run the script from RF-299 on real devices and record the results in docs/evidence and docs/BROWSER_SUPPORT_MATRIX.md.
- Acceptance: Each item on the RF-214 and RF-259 'not tested' list (screen reader, real phone, Safari, Firefox, forced colours) is PASS, FAIL with an issue, or explicitly waived by the owner.
- Files: `docs/evidence/RF-300.md`, `docs/RELEASE_CHECKLIST.md` (line 106, 'Manual screen-reader pass: OPEN').
- Approach: This task cannot be done by an automated agent. Volunteers may contribute through the issue template; the owner accepts the evidence.
- Tests: The evidence record.
- Owner: owner or volunteers with devices

**RF-301 Define the release policy and show the app version**
- Depends on: RF-261
- Deliverable: [Owner decision] Write the versioning policy (app SemVer, separate `templateVersion` and backup `schemaVersion`), add a tag-triggered release workflow that runs the existing release-archive check, and show version and short commit in Settings (lazy chunk).
- Acceptance: The policy lives in docs/RELEASE.md; a dry-run release on a branch builds the archive and fails if verification fails; the version appears in Settings and not in the entry bundle.
- Files: `docs/RELEASE.md`, `CHANGELOG.md`, `package.json`, new `.github/workflows/release.yml`, `tools/verify-release-archive.mjs`, Settings page.
- Approach: Tag `v0.1.0` exists on the remote, `package.json` says 0.1.0 and the changelog holds RF-245 to RF-260 as Unreleased. Creating tags and publishing releases stays with the owner.
- Tests: Dry-run workflow; unit test for version display.
- Owner: versioning policy and who may tag

**RF-302 Run the Phase 23 release gate on the deployed site**
- Depends on: RF-276, RF-279, RF-282, RF-283, RF-285, RF-286, RF-287, RF-290, RF-291, RF-294, RF-295, RF-296, RF-300, RF-301
- Deliverable: [Owner decision] Re-run the RF-214 checklist on the live URL, update docs and known issues, and propose the next version for the owner to tag.
- Acceptance: No PENDING or REQUESTED row remains, waivers are recorded by the owner, and the changelog has a release section ready to tag.
- Files: `docs/RELEASE_CHECKLIST.md`, `CHANGELOG.md`, `docs/USER_GUIDE.md`, `docs/evidence/RF-302.md`.
- Approach: Same shape as RF-259. Branch protection on `main` and any security-header hosting change remain owner decisions.
- Tests: The checklist run against the live site.
- Owner: tagging, waivers, branch protection


## 15. Sources

- [Jobscan: resume tables and columns](https://www.jobscan.co/blog/resume-tables-columns-ats/)
- [Resumap: same resume, 4 ATS parsers, 36 layouts](https://dev.to/resumap/we-ran-the-same-resume-through-4-real-ats-parsers-in-36-layouts-same-text-different-parses-3mfc)
- [Jobscan: page length and recruiter preference](https://www.jobscan.co/blog/page-length-is-not-what-recruiters-say-they-prefer/)
- [JSON Resume schema](https://docs.jsonresume.org/schema)
- [Guidepup](https://github.com/guidepup/guidepup)
- [Overleaf: creating accessible PDFs](https://docs.overleaf.com/writing-and-editing/creating-accessible-pdfs) (tagged PDF through `\DocumentMetadata{tagging=on}` needs TeX Live 2025 or later; whether the bundled pdfLaTeX supports it is unverified, and RF-268 probes it so a later task can be planned on evidence)
- [The Register on WebKit storage limits](https://www.theregister.com/2020/03/26/apple_relax_were_not_totally/) and [Apple developer forum thread](https://developer.apple.com/forums/thread/710157) (search results used as pointers only; behaviour unverified)
