# Engineering standards

Apply proportionately to actual task, not as a demand to introduce patterns everywhere. Explain choices in the task record.

| Area | Standard and rationale |
|---|---|
| Simplicity | Small coherent modules, KISS/YAGNI; avoid duplicate logic where proven; no speculative frameworks or premature abstractions. |
| Separation | Canonical resume domain independent of React, storage, compiler and rendering. Use adapters at external boundaries; keep pure functions testable. |
| TypeScript | Strict types, narrow `unknown` at boundaries, discriminated unions for statuses, no unjustified `any`, suppression or non-null assertions. Runtime schema validation for imports/storage. |
| React | Composition, stable entity IDs/keys, controlled validated forms, accessible native elements; keep derived state derived, cleanup effects and object URLs. Avoid duplicated sources of truth. |
| State/data | One canonical structured model; custom TeX independent; immutable snapshots, schema version/migrations, transactional writes and explicit conflicts. Handle quota and eviction with backup paths. |
| Determinism | Same canonical input + template version + settings produces same source; preserve original facts, dates and ambiguous text; no fake AI/ATS score. Tests use injected clocks/IDs where relevant. |
| LaTeX | Context-aware escaping, approved template assets, safe links, no arbitrary shell escape; custom source isolated, no silent truncation or stale PDF/TEX mismatch. |
| Workers | Typed messages, job identity, cancel/timeout, stale-response rejection, bounded memory and recovery; no network leakage. Use adapter/strategy only where interchangeable engines/templates justify it. |
| Security | Validate untrusted text, URL, file size/type and backup schema; prevent DOM injection, prototype pollution, path traversal and malicious TeX; least privilege, sanitized errors, no external runtime requests. |
| Accessibility | Semantic HTML, keyboard/focus support, labels and announced errors; usable zoom/contrast and non-color-only status. |
| Dependencies | Prefer built-ins/existing libs; exact compiler assets + checksums, locked npm graph, license/provenance review, no unreviewed packages or remote script injection. |
| Tests | Behavior-focused tests, boundary/negative cases, regression tests for discovered defects, deterministic synthetic fixtures; integration/browser evidence where required. |
| Performance | Measure before optimizing; worker for heavy compilation, lazy loading when useful, debounce autosave appropriately; record actual metrics not guesses. |
| Errors | Typed actionable failures, preserve existing good data, explicit retry/recovery; don't swallow errors or log personal data. |

## Patterns to consider, not require

Adapter for compiler/storage integrations; Strategy for validated template renderers or rule implementations; Repository for IndexedDB access if it separates persistence concerns; pure transformation pipeline for parsing/escaping/validation; state machine for compilation/editor transitions if complexity warrants it. Use plain functions if enough. Document pattern participants, trade-offs and tests; never claim SOLID or a named pattern just because it sounds professional.

## Review prompts

Could an invalid input lose data, inject markup/TeX, leak resume content, block the UI or generate stale output? Are failures visible and recoverable? Are types and assumptions enforced at runtime boundaries? Is there a simpler approach? Is offline behavior preserved? Is the user able to understand and correct an error? What changed in the threat model? Record relevant mitigations and remaining uncertainty; not every task needs every security control.
