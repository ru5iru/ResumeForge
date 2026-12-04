# Starter verification

This is preparation evidence, not MVP or browser compiler sign-off.

| Check | Result |
|---|---|
| Node / npm | Node v22.16.0, npm 10.9.2 available |
| `npm run check:plan` | PASS — 159 unique sequential task IDs, backward dependencies, valid status and roadmap alignment |
| `npm test` | PASS — 4 tests, 0 failures, 0 skipped |
| `bash tools/native-fixture-smoke.sh` | PASS — real native pdfLaTeX output and independent Poppler text extraction; ordered anchors and special characters verified |
| Dependency registry access | BLOCKED — DNS resolution for registry.npmjs.org unavailable in preparation environment |
| npm install, React typecheck/build, browser UI/CI | NOT RUN — dependency access blocker; no lockfile generated |
| WebAssembly compiler, offline PWA, IndexedDB, ATS application | NOT IMPLEMENTED / NOT TESTED — roadmap tasks pending |

All 159 tasks remain TODO because starter checks do not satisfy the full acceptance criteria for any task. RF-001 is the first implementation action. No remote repository created, no package binaries bundled, no actual resume data used.

Standalone compiler contract TypeScript check: PASS using available global tsc (not full application build).
