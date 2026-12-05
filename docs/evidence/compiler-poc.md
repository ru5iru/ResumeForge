# Gate 0 — Browser Compiler Proof-of-Concept Evidence

- **Baseline recorded:** 2026-12-04 (RF-002)
- **Baseline commit reference:** Accepted `main` post-RF-001 (`729d853`)
- **Fixture policy:** Synthetic fixtures only (`fixtures/sample-resume.tex`, `fixtures/expected-text.json`, `fixtures/sample-input.txt`, `fixtures/ambiguous-input.txt`). No personal resume data, no secrets, and no user-identifying local paths.
- **Gate status:** `SIGNED OFF` (ADR-0002 accepted by repository owner on 2026-12-05 — TeXlyre BusyTeX selected, SwiftLaTeX rejected as NO-GO, Phase 1 `RF-012` unlocked upon integration).

## 1. Baseline Environment

### Operating System and Hardware (Sanitized)

| Property | Recorded Value |
|---|---|
| Operating System | Microsoft Windows 11 Pro `10.0.26300` (Build `26300`, 64-bit) |
| CPU | Intel(R) Core(TM) i7-1065G7 @ 1.30GHz (4 cores / 8 threads) |
| Memory | 23.8 GiB RAM |
| Shell | Windows PowerShell `5.1.26100.9818` |

### Developer Runtimes and Tooling

| Tool | Recorded Version | Starter Constraint (`package.json`) |
|---|---|---|
| Node.js | `v22.22.1` | `>=22.12.0` (satisfied) |
| npm | `11.11.1` | `>=10` (satisfied) |
| Git | `2.52.0.windows.1` | Any modern Git |

### Target Browsers (Installed on Baseline Host)

| Browser | Recorded Version | Gate 0 Role |
|---|---|---|
| Google Chrome | `158.0.8127.88` | Primary desktop verification target |
| Microsoft Edge | `158.0.4370.45` | Primary desktop verification target |
| Mozilla Firefox | `161.0` | Secondary observation target (recorded separately) |

## 2. Synthetic Fixtures and Integrity Hashes

All Gate 0 compiler spikes must compile the exact synthetic fixture content below (LF-normalized SHA-256). For XeTeX candidates, only preamble/Unicode configuration may be adapted per `docs/COMPILER_POC.md` while keeping content and expected anchors unchanged.

| File | Bytes (LF) | SHA-256 (LF) | Purpose |
|---|---:|---|---|
| `fixtures/sample-resume.tex` | 901 | `e8c44d2812523447561e91c7ef5e13caec69d4a898a3983253a91ff83fb54d2b` | Primary synthetic LaTeX resume fixture (`Alex Example`, `alex@example.com`, `C#`, `R&D`, `100%`) |
| `fixtures/expected-text.json` | 289 | `6817d77205cb8ff4d8d9ce55a835f4a09f819b3e836883d518db5211016a52cc` | Ordered text anchors and required special tokens for PDF extraction checks |
| `fixtures/sample-input.txt` | 459 | `ec2d3984da1bf634976d1ab0ce9a27cb6fc12b8b782400cec5c425bf7e79a8a6` | Synthetic labeled plain-text resume fixture |
| `fixtures/ambiguous-input.txt` | 154 | `cf057901e4e3604553cf41da33d7cb87da1c2681aa15a463800ec67c88e7c597` | Synthetic ambiguous plain-text fixture |

## 3. Repeatable Environment Inspection Commands

Run from the repository root to reproduce the baseline measurements above:

### Runtime and Tooling Versions (Cross-Platform)

```sh
node -v
npm -v
git --version
```

### Synthetic Fixture LF SHA-256 Verification (Cross-Platform Node)

```sh
node -e "const fs=require('fs'),c=require('crypto');for(const f of ['ambiguous-input.txt','expected-text.json','sample-input.txt','sample-resume.tex']){const lf=Buffer.from(fs.readFileSync('fixtures/'+f,'utf8').replaceAll('\r\n','\n'),'utf8');console.log(f,lf.length,c.createHash('sha256').update(lf).digest('hex'));}"
```

### Windows OS, Hardware, and Installed Browser Versions (PowerShell 5.1)

```powershell
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
Write-Output "OS: $($os.Caption) $($os.Version) (Build $($os.BuildNumber), $($os.OSArchitecture))"
Write-Output "CPU: $($cpu.Name.Trim()) ($($cpu.NumberOfCores) cores / $($cpu.NumberOfLogicalProcessors) threads)"
Write-Output "RAM_GB: $([math]::Round($os.TotalVisibleMemorySize / 1MB, 1))"
@(
  @{ Name = 'Chrome'; Paths = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LocalAppData\Google\Chrome\Application\chrome.exe") },
  @{ Name = 'Edge'; Paths = @("$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe") },
  @{ Name = 'Firefox'; Paths = @("$env:ProgramFiles\Mozilla Firefox\firefox.exe", "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe") }
) | ForEach-Object {
  $p = $_.Paths | Where-Object { Test-Path $_ } | Select-Object -First 1
  Write-Output "$($_.Name): $(if ($p) { (Get-Item $p).VersionInfo.ProductVersion } else { 'NOT INSTALLED' })"
}
```

### Starter Quality Gate (Baseline Verification)

```sh
npm ci --no-fund
npm run check
```

## 4. Browser Compiler Candidates and Gate 0 Targets

No compiler binaries or TeX distributions are bundled yet. Exact upstream revisions, licenses, and asset checksums will be audited and pinned in RF-003, RF-004, and RF-006.

| Candidate | Upstream Repository | Engine Scope | Current Status |
|---|---|---|---|
| SwiftLaTeX | https://github.com/SwiftLaTeX/SwiftLaTeX | Browser WebAssembly pdfTeX / XeTeX engines with configurable package endpoint | `v20022022` (tag commit `912068d6`, default branch `87dfb950`); `AGPL-3.0` approved in ADR-0004 (RF-003); local-only manifest pinned in `experiments/compiler/swiftlatex/manifest.json` (RF-004, 9 engine files, ~5.58 MiB total / ~1.80 MiB pdfTeX; upstream worker defaults to `https://texlive2.swiftlatex.com/` and bundles no TeX Live packages/formats) |
| TeXlyre BusyTeX | https://github.com/TeXlyre/texlyre-busytex and https://github.com/TeXlyre/texlyre-busytex-build | Browser WebAssembly TeX engine/API and prebuilt TeX Live 2026 assets | `build_wasm_46ebb621...` (commit `46ebb621`, TeX Live 2026.0, Emscripten 5.0.4); `AGPL-3.0` approved in ADR-0004 (RF-003); local-only manifest pinned in `experiments/compiler/busytex/manifest.json` (RF-006, 7 modular files, ~121.78 MiB uncompressed; includes `texlive-basic` with `fontenc`, `inputenc`, `lmodern`, `geometry`, `hyperref`; zero runtime CDN URLs; shell-escape disabled) |
| PDF.js (supporting verification) | https://mozilla.github.io/pdf.js/ | Browser PDF preview and independent text extraction verification | `Apache-2.0` approved in ADR-0004 (RF-003, 2026-12-04); not yet installed |

### Suggested Gate 0 Performance and Size Targets (`docs/COMPILER_POC.md`)

- Initial engine + package asset footprint: `<= 100 MiB`
- Cold initialization: `<= 90 s`
- Warm compile median (p50 over 5 runs, 1–2 page synthetic sample): `<= 5 s`
- Warm compile maximum: `<= 15 s`
- Network isolation: zero third-party requests and zero resume data transfer after local asset installation/caching

## 5. Gate 0 Evidence Matrix (Populated Across RF-003–RF-011)

| Candidate / revision | License approved | PDF / extraction | Unicode | Offline / no network | Cancel / recover | Size / timings | Browser | Conclusion |
|---|---|---|---|---|---|---|---|---|
| SwiftLaTeX (`87dfb950` / `v20022022`) | approved (`AGPL-3.0`, ADR-0004) | BLOCKED (RF-005: `compileStatus=1`, `0` PDF bytes — `I can't find the format file 'swiftlatexpdftex.fmt'!`; upstream `PdfTeXEngine.js:237` bug) | not run (blocked by RF-005) | same-origin `/texlive/` enforced via CSP; requests `/texlive/pdftex/10/swiftlatexpdftex.fmt` (no bundled TeX Live assets) | not run (blocked by RF-005) | ~1.80 MiB pdfTeX engine only (no TeX Live); init 87 ms, failed compile 41 ms | Chrome `158.0.8127.88` (Windows 11) | BLOCKED locally — requires external/custom `Texlive-Ondemand` bundle; recommend moving to BusyTeX (RF-006) |
| BusyTeX (`46ebb621` / `TeX Live 2026.0`) | approved (`AGPL-3.0-or-later`, ADR-0004) | PASS (RF-007/RF-011: `exitCode=0`, `86,938` B `%PDF-`, 9/9 ordered anchors + `C#`, `R&D`, `100%` extracted on Chrome, Edge, and Firefox; `--no-shell-escape`) | PASS (RF-008: A4 + Letter 2-page PDFs, 0 missing-glyph warnings, accented Latin/ligatures/`C++`/`C#`/`.NET`/`R&D`/`100%`/`$250k` extracted; explicit Sinhala/Tamil warnings; 5 direct / 27 total TeX Live packages listed) | PASS (RF-009: SW pre-cached 10 assets, local server closed + CDP `offline: true`, clean reload compiled `86,938` B `%PDF-` in `3,191 ms`, 9/9 anchors extracted; `0` offline server requests, `0` third-party requests, `0` resume transfers; missing pkg failed locally in `315 ms`) | PASS (RF-010: invalid TeX failed in `505 ms`; `runaway.tex` terminated at `2,013 ms` via `worker.terminate()`; reinit `1,201 ms`, recovery compile `2,429 ms`, `86,938` B `%PDF-`, 9/9 anchors extracted) | `76.60 MiB` gzip (`121.78 MiB` raw); Chrome: init `1,628 ms`, cold `3,606 ms`, 5-run warm p50 `2,143 ms` / max `3,195 ms`; Edge: init `7,147 ms`, cold `4,734 ms`, warm `4,987 ms`; Firefox: init `3,524 ms`, cold `2,510 ms`, warm `2,113 ms` | Chrome `158.0.8127.88` (PASS), Edge `158.0.4370.45` (PASS), Firefox `161.0` (PASS) — Windows 11, `crossOriginIsolated: false` | SELECTED in ADR-0002 (owner-approved 2026-12-05) |
