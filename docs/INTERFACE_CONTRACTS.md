# Local interface contracts (proposed)

No REST endpoints. These contracts are implemented at the assigned task, not all present in starter code.

| Port | Input | Output / errors |
|---|---|---|
| parseResume | raw text, rules version | candidates with source line ranges, unparsed lines, warnings; no I/O |
| reviewImport | candidates + approvals | canonical draft; validation issues |
| resumeRepository | create/get/list/update(expectedRevision)/delete/duplicate | typed result: not_found, conflict, quota, storage, invalid |
| renderTemplate | validated document + immutable template revision | TeX source + expected ordered anchors; unsupported template, invalid config |
| CompilerPort | init, compile(jobId, source, timeoutMs), cancel, dispose | success with bytes or error/cancelled/timeout with bounded diagnostics |
| pdfInspector | PDF bytes | page count, page text items/coordinates; malformed, too_large |
| validateATS | PDF inspection + expected anchors + rules version | per-rule results + severity, evidence and caveats |
| backupService | validated versioned envelope + conflict policy | preview and atomic import; invalid, conflict, unsupported_version, quota |

Compiler contract stub is `src/modules/compiler/contract.ts`. Evolve only after POC. Worker protocol: init(requestId), compile(jobId, source, timeoutMs), progress(jobId, stage), result(jobId, status, bytes/log/code), cancel(jobId). Use discriminated unions and runtime validation. Reject unknown commands, wrong IDs, oversized payloads. Do not let arbitrary source request filesystem paths or network URLs. Coordinator computes active source hash before compile, compares job ID/hash on response, and disposes stale results. An artifact is current iff its source hash and engine/template settings match active source; validation freshness also requires PDF hash, rule version and expected revision.

## Source state machine

Generated mode → user edits source → custom override created (base revision/hash retained). Structured edit in custom mode → mark divergence; keep override, explicitly replace with regenerated source, or return to generated mode. Changing template while custom source active uses same guard. Arbitrary source cannot round-trip into structured JSON. On failed compile, previous artifact remains separately identifiable as stale. On custom-source validation, distinguish original expected-content comparison from actual content intentionally removed by user. Never infer ATS pass from compile success.
