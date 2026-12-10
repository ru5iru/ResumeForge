# ResumeForge Windows Native Shell Prototype (Tauri v2)

Optional post-MVP Windows desktop wrapper implementing `docs/adr/0005-native-packaging-tauri.md`.

## Security & Minimum Capabilities

- **Zero filesystem plugins:** No `tauri-plugin-fs` or `fs:*` capabilities.
- **Zero shell/process plugins:** No `tauri-plugin-shell` or `shell:*` capabilities; LaTeX compilation reuses the exact in-browser WebAssembly BusyTeX worker.
- **Zero custom IPC commands:** `capabilities/default.json` grants only `core:default`.
- **Strict CSP parity:** `tauri.conf.json` enforces the same `connect-src 'self'` and `'wasm-unsafe-eval'` CSP as `public/_headers`.

## Building & Verifying on Windows (Requires Rust + MSVC Build Tools)

1. Build the static frontend bundle from repository root:
   ```powershell
   npm ci
   npm run build
   ```
2. Build the Windows prototype installers (NSIS `.exe` and WiX `.msi`) on a Windows host with Rust (`cargo`) and Visual Studio C++ Build Tools installed:
   ```powershell
   cd desktop/src-tauri
   cargo build --release
   # Or with @tauri-apps/cli:
   npx @tauri-apps/cli build --bundles nsis,msi
   ```
3. Verify install/uninstall:
   - Run the generated NSIS/MSI installer, launch ResumeForge, create/compile/export a synthetic resume, and verify local IndexedDB persistence across restart.
   - Uninstall via Windows **Settings → Apps → Installed apps** and verify application binaries are removed cleanly.
