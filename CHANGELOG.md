# Changelog

All notable changes to ResumeForge are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning.

## [0.1.0] - 2026-12-10

### Added
- **Local-first offline architecture:** Browser-first desktop-installable PWA with zero application backend, zero telemetry, and zero external runtime API calls.
- **IndexedDB storage & resilience:** Typed Dexie schema (`resumes`, `sourceOverrides`, `versions`, `artifacts`, `drafts`, `preferences`), optimistic revision locking, multi-tab conflict copy preservation, quota recovery exports, and fail-closed schema migrations.
- **Deterministic parser & guided import:** Rule-based raw text and `.txt` resume parser with unclassified review queue and zero fact invention.
- **Structured & Custom LaTeX editor:** Guided forms for Contact, Summary, Experience, Education, Skills, Projects, Certifications, and optional sections, plus direct LaTeX editing with a divergence guard.
- **Four ATS-friendly LaTeX templates:** Classic, Modern, Professional, and Academic templates with strict escaping and bounded typography/layout controls.
- **Local WebAssembly PDF compilation:** Worker-isolated BusyTeX compiler adapter with manifest SHA-256 integrity checks, cancellation, timeout enforcement, and latest-job coordination.
- **Technical ATS readability validation:** PDF.js text extraction, contact readability, standard headings, reading order, text completeness, and layout/font heuristics (explicitly scoped to technical PDF readability only).
- **Backup, privacy & PWA offline:** Single-resume and full JSON backup/restore with transactional preview, Service Worker precaching, offline readiness indicator, and non-disruptive updates.
- **Release hardening documentation:** End-user guide (`docs/USER_GUIDE.md`), static HTTPS deployment & rollback runbook (`docs/DEPLOYMENT_RUNBOOK.md`), browser support matrix (`docs/BROWSER_SUPPORT_MATRIX.md`), performance budgets (`docs/PERFORMANCE_BUDGETS.json`), third-party notices (`THIRD_PARTY_NOTICES.md`), and MVP release checklist (`docs/RELEASE_CHECKLIST.md`).

### Verified Baseline
- Accepted MVP pre-tag `main` commit: `ed4d1e0` (PR #65, `RF-001`–`RF-154` & `RF-160` complete).
