# System architecture

## Decision

Single static React/TypeScript application (Vite), browser storage and local WebAssembly compilation. PWA first; Tauri optional later. No API server, SQL server, queue infrastructure or AI. Hosting distributes static resources; no resume processing on host. Initial compiler choice is conditional on ADR-002.

```mermaid
flowchart TD
  Input[Raw text / TXT / manual] --> Parser[Deterministic parser + review]
  Parser --> Model[Canonical resume JSON]
  Model --> Editor[Structured editor]
  Editor --> Model
  Model --> Store[(IndexedDB)]
  Model --> Template[Versioned template renderer]
  Template --> Generated[Generated TeX]
  Generated --> Source[Active source / custom override]
  Source --> Worker[Local compiler worker]
  Worker --> PDF[PDF bytes + diagnostics]
  PDF --> Preview[PDF.js preview]
  PDF --> ATS[Text + geometry checks]
  Model --> ATS
  PDF --> Artifact[Matching version snapshot]
  Source --> Artifact
  ATS --> Artifact
  Artifact --> Store
  Artifact --> Export[PDF / TEX / JSON backup]
```

## Stack and adoption sequence

React/TypeScript/Vite scaffold now. Add Tailwind and selective shadcn primitives, React Router (hash routes), Zustand for session/UI state, React Hook Form, Zod, Dexie, CodeMirror 6, PDF.js, Vitest, Playwright in their assigned tasks. Do not install unused packages. Pin versions in lockfile. Use browser APIs for File/Blob, IndexedDB through Dexie, crypto.subtle hashes and service worker; feature detect. No external fonts/CDNs. SwiftLaTeX and TeXlyre BusyTeX candidates; evaluate exact versions, security, licenses and asset availability before adoption. Choose one production adapter only. Native pdfLaTeX fixture is a baseline, not selected runtime.

## Dependency boundaries

`core` owns canonical types, validation and pure helpers; no browser or React imports. `parser`, `templates`, `ats` contain pure rules plus small boundary adapters; no UI dependencies in pure modules. `storage` owns migrations/repositories and transactions; never exposes Dexie tables directly to UI. `compiler` owns provider port, coordinator, worker protocol and lifecycle; UI cannot invoke vendor APIs directly. `editor` orchestrates form state, source modes and autosave. `export` owns serialization/download and transactional restore orchestration. `app` wires modules and UI; no duplicate business rules. Shared schemas/types may be imported by features; cross-feature orchestration in application services, not cyclic imports.

## Data flow and invariants

Canonical JSON is the only truth for structured content. Raw text is imported read-only; parser emits candidates, not facts. The generated source is a deterministic derivation of content + settings + template version. Custom source is a separate stored string and records its base source hash/revision. PDF is linked to exact active-source SHA-256, compile job ID and engine/asset version. Validation linked to PDF hash and expected-content revision/rules version. Changing inputs invalidates freshness, not the last successful artifact. Snapshot and artifact metadata persist atomically after successful generation. When saving fails, keep in-memory state and offer direct download.

## Worker and offline topology

A provider may already manage a worker; do not nest workers unnecessarily. The coordinator owns exactly one active compilation per workspace and queues at most the latest request. Cancellation/timeout terminates the underlying worker if engine cannot cooperatively abort. Reinitialize safely; discard responses from old job IDs. Use transferable PDF byte buffers. Keep compiler VFS scoped to one job and clear before reuse. Same-origin, pinned resources only; no network at compile time after readiness. Service worker versions app shell and compiler assets as a coherent set. Avoid caching personal content in Cache Storage. Updates activate after save/confirmation; preserve old compatible assets while a job is running.

## Deployment

Static HTTPS hosting with configurable base path, hash routing, same-origin asset URLs, WASM MIME, worker/CSP policies tested against chosen engine. Localhost for development. No service worker in routine dev unless testing PWA. A browser origin change changes storage namespace; export backup before migration. IndexedDB is not encrypted by application; browser/OS controls protect access. See security and release docs.
