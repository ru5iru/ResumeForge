import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createDatabase } from '../storage/db';
import { createResumeRepository } from '../storage/resumeRepository';
import { createSourceOverrideRepository } from '../storage/sourceOverrideRepository';
import { buildFullBackupExport } from './fullBackupExport';
import { parseBackupJson } from './backupParser';
import { executeTransactionalRestore } from './transactionalRestore';

function createOriginWorkspace(originLabel: string) {
  const idbFactory = new IDBFactory();
  const db = createDatabase({
    name: `resumeforge-${originLabel}`,
    indexedDB: idbFactory,
    IDBKeyRange,
  });
  return {
    db,
    resumes: createResumeRepository(db),
    overrides: createSourceOverrideRepository(db),
  };
}

describe('Browser <-> Native Tauri data portability round-trip (RF-158)', () => {
  it('round-trips resumes, custom LaTeX overrides, and preferences cleanly across isolated browser and native origins', async () => {
    // 1. Browser PWA origin (e.g., https://resumeforge.app)
    const browserOrigin = createOriginWorkspace('browser-https-origin');
    const created = await browserOrigin.resumes.create({
      title: 'Ada Lovelace — Portability Fixture',
      contact: { fullName: 'Ada Lovelace', email: 'ada@example.com', links: [] },
      summary: 'Created in browser PWA origin.',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const overrideSaved = await browserOrigin.overrides.saveOverride({
      resumeId: created.value.id,
      source: '\\documentclass{article}\n\\begin{document}Ada Lovelace Custom\\end{document}\n',
      baseRevision: created.value.revision,
      baseHash: 'a'.repeat(64),
    });
    expect(overrideSaved.ok).toBe(true);
    if (!overrideSaved.ok) return;

    const browserExport = await buildFullBackupExport({
      resumes: [created.value],
      sourceOverrides: [overrideSaved.value],
      preferences: [
        { key: 'theme', value: 'system', schemaVersion: 1, updatedAt: created.value.updatedAt },
      ],
    });
    expect(browserExport.ok).toBe(true);
    if (!browserExport.ok) return;

    // 2. Completely separate Native Tauri WebView2 origin (http://tauri.localhost)
    const nativeOrigin = createOriginWorkspace('native-tauri-localhost');
    const nativeBefore = await nativeOrigin.resumes.list();
    expect(nativeBefore.ok).toBe(true);
    if (nativeBefore.ok) {
      expect(nativeBefore.value).toHaveLength(0);
    }

    const parsedForNative = await parseBackupJson(browserExport.json);
    expect(parsedForNative.ok).toBe(true);
    if (!parsedForNative.ok) return;

    const restoredInNative = await executeTransactionalRestore({
      envelope: parsedForNative.envelope,
      decodedArtifacts: parsedForNative.decodedArtifacts,
      mode: 'merge-keep-existing',
      explicitConfirmation: true,
      db: nativeOrigin.db,
    });
    expect(restoredInNative.ok).toBe(true);
    if (restoredInNative.ok) {
      expect(restoredInNative.applied.resumesWritten).toBe(1);
      expect(restoredInNative.applied.overridesWritten).toBe(1);
      expect(restoredInNative.applied.preferencesWritten).toBe(1);
    }

    // Verify native origin re-export produces identical payload hash before edits
    const nativeResumes = await nativeOrigin.resumes.list();
    const nativeOverride = await nativeOrigin.overrides.getOverride(created.value.id);
    const nativePrefs = await nativeOrigin.db.preferences.toArray();
    expect(nativeResumes.ok).toBe(true);
    expect(nativeOverride.ok).toBe(true);
    if (!nativeResumes.ok || !nativeOverride.ok || !nativeOverride.value) return;

    const nativeVerifyExport = await buildFullBackupExport({
      resumes: nativeResumes.value,
      sourceOverrides: [nativeOverride.value],
      preferences: nativePrefs,
    });
    expect(nativeVerifyExport.ok).toBe(true);
    if (nativeVerifyExport.ok) {
      expect(nativeVerifyExport.envelope.payloadSha256).toBe(browserExport.envelope.payloadSha256);
    }

    // 3. Edit in Native origin and round-trip back to Browser origin
    const editedInNative = await nativeOrigin.resumes.update(
      created.value.id,
      created.value.revision,
      { summary: 'Updated inside native Tauri desktop app.' },
    );
    expect(editedInNative.ok).toBe(true);
    if (!editedInNative.ok) return;

    const nativeReturnExport = await buildFullBackupExport({
      resumes: [editedInNative.value],
      sourceOverrides: [nativeOverride.value],
      preferences: nativePrefs,
    });
    expect(nativeReturnExport.ok).toBe(true);
    if (!nativeReturnExport.ok) return;

    const parsedForBrowser = await parseBackupJson(nativeReturnExport.json);
    expect(parsedForBrowser.ok).toBe(true);
    if (!parsedForBrowser.ok) return;

    const restoredInBrowser = await executeTransactionalRestore({
      envelope: parsedForBrowser.envelope,
      decodedArtifacts: parsedForBrowser.decodedArtifacts,
      mode: 'merge-overwrite-conflicts',
      explicitConfirmation: true,
      db: browserOrigin.db,
    });
    expect(restoredInBrowser.ok).toBe(true);

    const finalBrowserResume = await browserOrigin.resumes.get(created.value.id);
    expect(finalBrowserResume.ok).toBe(true);
    if (finalBrowserResume.ok) {
      expect(finalBrowserResume.value.summary).toBe('Updated inside native Tauri desktop app.');
      expect(finalBrowserResume.value.revision).toBe(2);
    }

    browserOrigin.db.close();
    nativeOrigin.db.close();
  });
});
