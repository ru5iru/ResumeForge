# ResumeForge MVP Release Checklist

**Release Target:** MVP (`v0.1.0` candidate, Phase 0–9)
**Checklist Task:** `RF-154`
**Date:** `2026-12-10`
**Overall MVP Readiness Status:** **READY FOR RELEASE TAGGING (`RF-155`)** pending final PR review & green CI on `main`.

---

## 1. Roadmap Completion Status

- **Phase 0 · Foundations & Toolchain (`RF-001`–`RF-010`, `RF-160`):** `DONE`
- **Phase 1 · Compiler Gate & License Audit (`RF-011`–`RF-017`):** `DONE`
- **Phase 2 · Core Domain & Storage (`RF-018`–`RF-040`):** `DONE`
- **Phase 3 · Parser & Guided Import (`RF-041`–`RF-061`):** `DONE`
- **Phase 4 · Structured Editor Workspace (`RF-062`–`RF-083`):** `DONE`
- **Phase 5 · Templates & LaTeX Generation (`RF-084`–`RF-098`):** `DONE`
- **Phase 6 · Browser Compiler & Source Workspace (`RF-099`–`RF-115`):** `DONE`
- **Phase 7 · ATS Readability Validation (`RF-116`–`RF-129`):** `DONE`
- **Phase 8 · Backup, Privacy & PWA Offline (`RF-130`–`RF-144`):** `DONE`
- **Phase 9 · Release Hardening (`RF-145`–`RF-154`):** `DONE` (`RF-155` Tag release is the sole remaining release-execution step)
- **Phase 10 · Optional Native Packaging (`RF-156`–`RF-159`):** Post-MVP optional (not blocking MVP release)

**Pending blocking MVP tasks:** **0**

---

## 2. Architecture, Licensing & Owner Sign-Off

| Gate / Artifact | Status | Evidence Reference |
| --- | --- | --- |
| Compiler licensing & BusyTeX owner sign-off | **APPROVED** | `docs/adr/0004-compiler-licensing.md`, `docs/adr/0002-compiler-selection.md`, `docs/evidence/RF-003.md`, `docs/evidence/RF-011.md` |
| Third-party notices & license inventory | **VERIFIED** | `THIRD_PARTY_NOTICES.md`, `tests/third-party-notices.test.mjs`, `docs/evidence/RF-146.md` |
| Dependency audit (`npm audit --audit-level=high`) | **0 HIGH/CRITICAL** | `docs/evidence/RF-146.md` |
| Privacy & CSP security audit | **VERIFIED** | `public/_headers`, `tests/privacy-audit.test.mjs`, `docs/evidence/RF-145.md` |

---

## 3. Quality, Verification & Hardening Evidence

| Verification Area | Status | Evidence Reference |
| --- | --- | --- |
| Full local check suite (`npm run check`) | **PASSING** | `docs/evidence/RF-154.md` (`check:plan`, `format:check`, `lint`, `test`, `test:unit`, `build`) |
| Accessibility audit (keyboard, focus, landmarks, labels) | **PASSING** | `src/components/ui/accessibilityAudit.test.tsx`, `docs/evidence/RF-147.md` |
| Performance & bundle budgets | **PASSING** | `docs/PERFORMANCE_BUDGETS.json`, `tests/performance-budgets.test.mjs`, `docs/evidence/RF-148.md` |
| Browser support matrix (Chrome/Edge PWA + Firefox browser mode) | **VERIFIED** | `docs/BROWSER_SUPPORT_MATRIX.md`, `tests/browser-matrix.test.mjs`, `docs/evidence/RF-149.md` |
| Storage resilience (eviction, quota, multi-tab, migration) | **PASSING** | `src/modules/storage/storageResilience.test.ts`, `docs/evidence/RF-150.md` |
| PDF interoperability across all 4 templates | **VERIFIED** | `src/modules/validation/pdfInteroperability.test.ts`, `tests/pdf-interop-poppler.test.mjs`, `docs/evidence/RF-151.md` |
| End-user documentation (no developer tools required) | **COMPLETE** | `docs/USER_GUIDE.md`, `tests/user-guide.test.mjs`, `docs/evidence/RF-152.md` |
| Static HTTPS deployment & rollback runbook | **TESTED** | `docs/DEPLOYMENT_RUNBOOK.md`, `tests/deployment-runbook.test.mjs`, `docs/evidence/RF-153.md` |
| Per-task engineering records (`RF-001`–`RF-154`, `RF-160`) | **COMPLETE** | `docs/evidence/RF-001.md` through `docs/evidence/RF-154.md` & `docs/evidence/RF-160.md` |

---

## 4. Explicit Limitations & Release Notes

- Native Poppler `pdftotext` checks (`tests/pdf-interop-poppler.test.mjs`) run automatically on Linux/CI hosts with `poppler-utils` installed and skip cleanly on Windows developer machines where `pdftotext` is absent; all four templates are verified locally via real `pdfjs-dist` extraction and an independent raw PDF 1.4 structural/stream parser.
- Local JSON backups are unencrypted plaintext and documented accordingly in `docs/USER_GUIDE.md`.
- ATS validation checks technical PDF readability only and makes zero ATS ranking or hiring guarantees.

---

## 5. Final Sign-Off Gate

- [x] Zero pending blocking MVP tasks (`RF-001`–`RF-154` and `RF-160` complete).
- [x] License owner sign-off recorded in `docs/adr/0004-compiler-licensing.md` and `THIRD_PARTY_NOTICES.md`.
- [x] Local verification (`npm run check` + task-record validator) green on release candidate branch.
- [ ] PR merged with green GitHub Actions CI on `main` (required before executing `RF-155 — Tag release`).
