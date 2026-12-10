# ResumeForge Optional Native Distribution, Signing & Update Model

**Task:** `RF-159` (Phase 10 · Optional native packaging, post-MVP)
**Related ADR:** `docs/adr/0005-native-packaging-tauri.md`
**Publishing Gate Status:** **PENDING_OWNER_SIGN_OFF** — Do **not** publish signed or unsigned native binaries until the release owner explicitly accepts this signing and distribution model.

---

## 1. Code Signing Requirements

| Platform | Signing Mechanism | Requirement Before Public Release |
| --- | --- | --- |
| Windows 10/11 (`.exe` NSIS / `.msi` WiX) | Authenticode Code Signing Certificate (Trusted Signing / EV or OV certificate with RFC 3161 timestamping) | Required to avoid Windows SmartScreen "Unknown Publisher" warnings and verify publisher integrity. Signing private keys must remain in a hardware token or cloud KMS — never committed to Git. |
| macOS (future, deferred) | Apple Developer ID Application + Installer certificates + Apple notarization (`notarytool`) | Required for Gatekeeper acceptance on macOS 13+. |
| Linux (future, deferred) | GPG detached signatures (`.asc`) + `SHA256SUMS` | Required for reproducible package verification. |

---

## 2. Update Policy (Zero Silent Background Execution)

- **Default for initial optional native release:** **Manual / explicit user-initiated updates** via signed GitHub Release downloads + published `SHA256SUMS.txt`.
- **No silent auto-updater in MVP/prototype:** `desktop/src-tauri/Cargo.toml` intentionally omits `tauri-plugin-updater` so the desktop shell makes **zero** outbound network requests (`connect-src 'self'`).
- **Future opt-in updater (only if owner approves later):** Must verify Ed25519 signature over release manifest + installer payload, prompt the user explicitly before downloading, and never interrupt an active edit or compile.

---

## 3. OS Packaging & Verification Checklist

Before publishing any Windows native release artifact on a Rust-equipped Windows build runner:

1. Build `dist/` from a verified release tag (`npm ci && npm run check && npm run build`).
2. Verify `tests/tauri-prototype.test.mjs` passes (strict `core:default` capabilities, zero `fs:*`/`shell:*` plugins, CSP parity).
3. Build signed NSIS (`.exe`) and WiX (`.msi`) installers from `desktop/src-tauri/`.
4. Verify Authenticode signature (`signtool verify /pa /v <installer>`).
5. Publish `SHA256SUMS.txt` alongside installers.
6. Verify clean install, local resume create/compile/export, browser-to-native backup round-trip (`docs/NATIVE_DATA_PORTABILITY.md`), and clean uninstall on a clean Windows 11 test VM.

---

## 4. Release Owner Sign-Off Gate

| Decision Item | Owner Decision |
| --- | --- |
| Approve Windows Authenticode signing certificate / KMS procurement | `PENDING_OWNER_SIGN_OFF` |
| Approve manual signed GitHub Releases (no background auto-updater) | `PENDING_OWNER_SIGN_OFF` |
| Authorize first public Windows native binary publication | `PENDING_OWNER_SIGN_OFF` |
