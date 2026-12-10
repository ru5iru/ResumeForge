# ResumeForge Static HTTPS Deployment Runbook

ResumeForge is a 100% static client-side PWA with zero application backend, zero server-side databases, and zero external runtime API calls. Deploying ResumeForge consists solely of building `dist/` from a verified commit and serving it over HTTPS with strict security and cache headers.

---

## 1. Reproducible Build & Pre-Deployment Verification

Run from a clean checkout of the target release commit:

```bash
npm ci
npm run check
npm run build
```

Verify that `dist/` contains:
- `dist/index.html`
- `dist/manifest.webmanifest`
- `dist/sw.js`
- `dist/_headers`
- Hashed static bundles under `dist/assets/`
- Versioned local compiler manifest/assets under `dist/compiler/` (when bundled)

---

## 2. Static HTTPS Hosting Requirements

- **HTTPS required:** Service Workers, PWA installation, Web Crypto (`crypto.subtle`), and persistent storage (`navigator.storage.persist`) require a secure context (`https://`, or `http://localhost` for local preview).
- **Recommended static hosts:** Cloudflare Pages, Netlify, GitHub Pages (with HTTPS enforced), or any static CDN/reverse proxy serving `dist/`.
- **Routing:** ResumeForge uses hash routing (`/#/`, `/#/editor`, `/#/import`, `/#/settings`) so static hosts do **not** need server-side SPA rewrite hacks and work identically on subpaths or root domains.
- **No backend services:** Do not attach telemetry scripts, analytics tags, or third-party CDN script injections at the hosting layer.

---

## 3. Content Security Policy (CSP) and Security Headers

ResumeForge ships `public/_headers` (copied into `dist/_headers`) and mirrors the baseline CSP in `index.html`. Configure your static host or CDN to serve these exact HTTP response headers on `/*`:

```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
```

Key invariants:
- `connect-src 'self'` blocks any accidental outbound data exfiltration.
- `'wasm-unsafe-eval'` permits local WebAssembly compilation without enabling general `eval`.
- `frame-ancestors 'none'` prevents clickjacking (enforced via HTTP header).

---

## 4. Cache Headers Policy

Apply differentiated caching so updates propagate promptly while immutable hashed assets stay fast and offline-friendly:

| Path Pattern | `Cache-Control` Header | Rationale |
| --- | --- | --- |
| `/index.html`, `/sw.js`, `/manifest.webmanifest` | `no-cache, must-revalidate` | Ensures browsers immediately check for new releases and Service Worker updates. |
| `/assets/*` | `public, max-age=31536000, immutable` | Vite content-hashed JS/CSS/font bundles never change for a given filename. |
| `/compiler/*` | `public, max-age=31536000, immutable` | Versioned compiler assets verified by SHA-256 manifest integrity checks. |

---

## 5. Production Preview Verification

Before publishing to production, preview the exact `dist/` output locally:

```bash
npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

Verify against `http://127.0.0.1:4173/`:
1. HTTP `200 OK` for `/`, `/manifest.webmanifest`, `/sw.js`, and hashed `/assets/*`.
2. Zero browser console errors and zero third-party network requests (`connect-src 'self'`).
3. Dashboard loads, resume creation/edit works, and Service Worker registers cleanly.

---

## 6. Rollback Procedure

Because ResumeForge is stateless on the server and stores all user data locally in IndexedDB:

1. **Identify the last known good release:** Select the previous verified release tag or commit SHA (for example, `v0.1.0` or the prior deployment artifact in Cloudflare Pages / Netlify / GitHub Pages).
2. **Redeploy previous static artifact:**
   - **Platform instant rollback (Cloudflare Pages / Netlify):** Promote the previous verified deployment directly to production.
   - **Git-based static rollback:**
     ```bash
     git checkout <previous-verified-tag-or-sha>
     npm ci
     npm run build
     # Publish dist/ to static host
     ```
3. **Service Worker cache safety:** Because `/sw.js` and `/index.html` are served with `no-cache, must-revalidate`, returning clients fetch the rolled-back Service Worker on next navigation and activate its shell cache (`resumeforge-shell-vN`), deleting stale caches automatically on `activate`.
4. **User data safety across rollbacks:**
   - Rollbacks within the same IndexedDB schema version (`DB_SCHEMA_VERSION = 1`) preserve all user resumes, overrides, versions, and drafts transparently.
   - If a rollback ever encounters a database upgraded by a newer schema version, `openAndMigrateDatabase` **fails closed** (`incompatible_future_db`) without deleting or corrupting user data, prompting the user to export/wait for the newer version.
5. **Post-rollback verification:** Confirm HTTP `200 OK` on `/`, verify `dist/sw.js` matches the rolled-back build, and confirm zero console errors in a fresh browser tab.
