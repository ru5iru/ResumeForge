# Third-party review

Application license: **`AGPL-3.0-or-later`** (selected by repository owner on 2026-12-12 in `RF-197`; see root `LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, and deployed copies in `public/`). No third-party compiler binaries, font binaries, TeX packages, or `node_modules` are committed to Git. Review exact versions and licenses before shipping. Source URLs are not a grant of rights.

## Audited third-party components (RF-001 & RF-003)

| Component | Reference | Audited revision / version | Verified license | Status |
|---|---|---|---|---|
| SwiftLaTeX | https://github.com/SwiftLaTeX/SwiftLaTeX | `master` @ `87dfb950eb9c8e9dcd4ee2a3ac97fbbbacfc618a` (2024-06-18); release `v20022022` | `AGPL-3.0` (`LICENSE` blob `0ad25db4...`) | Licensing approved (Option A, ADR-0004, 2026-12-04); no binaries bundled yet (RF-004) |
| TeXlyre BusyTeX | https://github.com/TeXlyre/texlyre-busytex | `main` @ `61b83cde2836d42cf941f6559d36c9678d52cbf2` (2026-10-16); npm `1.4.1` / `assets-v1.4.1` | `AGPL-3.0-or-later` (`package.json` + `LICENSE`) | Licensing approved (Option A, ADR-0004, 2026-12-04); no binaries bundled yet (RF-006) |
| TeXlyre BusyTeX Build | https://github.com/TeXlyre/texlyre-busytex-build | `main` @ `d45c17bf9e9cff60b1092024730561b51777d453` (2026-10-16); `v2026.1.0` / `texlive-full-2026.1.0` | `AGPL-3.0` (`LICENSE` + `NOTICE`; upstream `busytex/busytex` attributed as MIT) | Licensing approved (Option A, ADR-0004, 2026-12-04); no assets bundled yet (RF-006) |
| pdfTeX / XeTeX engines | CTAN `pdftex`, `xetex` | TeX Live distribution | `GPL-2.0-or-later` (`pdftex`), `MIT`/`X11` (`xetex`) | Audited in RF-003; exact TeX Live manifest pending RF-004/RF-006 |
| Fixture TeX packages (`latex-base`, `geometry`, `hyperref`) | CTAN | `latex-base` (2026-11-01), `geometry` `6.3a`, `hyperref` `7.01u` | `LPPL-1.3c` / `LPPL-1.3` | Audited in RF-003; redistribute unmodified with notices |
| Latin Modern fonts (`lm` / `lmodern`) | CTAN `lm` | `2.005` | `GUST Font License 1.0` (`gfl`) | Audited in RF-003; PDF embedding permitted; include manifest/license when bundling fonts |
| PDF.js (supporting verification) | https://github.com/mozilla/pdf.js | Pending installation | `Apache-2.0` | Audited in RF-003; compatible with AGPL-3.0 |
| React / Vite / TypeScript starter npm modules | `package-lock.json` | 119 lockfile entries (`react@19.3.1`, `vite@7.3.8`, `typescript@5.9.3`) | `MIT` (110), `ISC` (5), `Apache-2.0` (2, dev), `CC-BY-4.0` (1, dev), `BSD-3-Clause` (1, dev) | Audited in RF-001 (`npm audit`: 0 vulnerabilities); runtime deps are MIT-only |
| `@axe-core/playwright` and `axe-core` | `package-lock.json` | `4.14.1` (exact, dev-only) | `MPL-2.0` (verified in `node_modules/axe-core/package.json`) | Added in RF-212 for automated accessibility checks. Test-time only: never bundled, shipped or redistributed. MPL-2.0 is a new license for this repository; **owner confirmation requested in the RF-210–RF-214 PR** (removing it means deleting `e2e/rf212-axe-accessibility.spec.ts` and the two dev dependencies) |

For every shipped component: exact version/commit, source URL, checksum, SPDX or full license, copyright notice, redistribution/source-offer obligations, modification record, review owner, and decision. See [ADR-0004](adr/0004-compiler-licensing.md) for the full source-distribution and compliance plan. No application `LICENSE` file until owner explicitly selects one. Legal review recommended before public/commercial distribution.
