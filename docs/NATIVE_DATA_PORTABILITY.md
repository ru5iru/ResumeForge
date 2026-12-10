# Browser & Native Desktop Data Portability

ResumeForge uses the exact same local JSON backup format across both the browser PWA and the optional Tauri v2 Windows desktop app.

---

## Why Browser and Native Storage Are Separate

Web browsers and Tauri's embedded WebView2 isolate IndexedDB databases strictly by **origin** (scheme + host + port):

- **Browser PWA origin:** `https://<your-host>` (for example, `https://ru5iru.github.io`)
- **Native Windows Tauri origin:** `http://tauri.localhost` (or `tauri://localhost`)

Because these origins are isolated by the browser security model — and because ResumeForge intentionally grants **zero** host filesystem permissions to the Tauri shell (`docs/adr/0005-native-packaging-tauri.md`) — resumes stored in your browser will **not** automatically appear in the native desktop app, and vice versa.

---

## Moving Resumes Between Browser and Native

1. **Export from the source app:**
   - Open **Backup & Storage** and click **Export Full Backup (`.json`)** (or export a single resume `.json`).
   - Save the file to a private local folder.
2. **Import into the destination app:**
   - Open **Backup & Storage** in the destination app (Browser PWA or Native Desktop).
   - Select the `.json` backup file and review the **Restore Preview** counts and conflict list.
   - Choose **Merge (Keep Existing)**, **Merge (Overwrite Conflicts)**, or **Replace All**, then confirm.
3. **Verify round-trip integrity:**
   - ResumeForge validates the backup schema and SHA-256 payload digest before applying any write transactionally.
   - Custom LaTeX overrides, version snapshots, and preferences transfer identically across origins (`src/modules/backup/portabilityRoundTrip.test.ts`).

> **Security Note:** Exported `.json` backups are unencrypted plaintext. Delete temporary transfer copies or store them in an encrypted folder once imported.
