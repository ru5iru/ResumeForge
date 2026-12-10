import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId, nowUtcTimestamp } from '../core';
import {
  backupEnvelopeSchema,
  computeBackupPayloadHash,
  PLAINTEXT_BACKUP_WARNING,
} from './backupEnvelope';
import { buildSingleResumeBackupExport } from './singleResumeExport';

describe('singleResumeExport (RF-131)', () => {
  it('exports single resume with override and settings and round-trips canonical fields + Unicode verbatim', async () => {
    const base = createEmptyResumeDocument('Résumé — 田中太郎 (C++ / Zürich)');
    const resume = {
      ...base,
      contact: {
        ...base.contact,
        fullName: 'Renée Müller — 田中太郎',
        email: 'renee@example.com',
        location: 'Zürich, Schweiz',
      },
      summary: 'Distributed systems & compiler engineer — 99.95% uptime · 東京.',
      experience: [
        {
          id: createId(),
          role: 'Staff Engineer',
          company: 'Éclair Systems',
          start: { year: 2022, month: 3 },
          current: true,
          bullets: [{ id: createId(), text: 'Improved café & naïve search by 3×.' }],
        },
      ],
    };

    const override = {
      resumeId: resume.id,
      mode: 'custom' as const,
      detached: true as const,
      source:
        '\\documentclass{article}\n% Custom Unicode: Résumé — 東京\n\\begin{document}Hi\\end{document}',
      baseRevision: resume.revision,
      baseHash: 'a'.repeat(64),
      updatedAt: nowUtcTimestamp(),
    };

    const preferences = [
      {
        key: 'editor.fontSize',
        schemaVersion: 1 as const,
        value: 14,
        updatedAt: nowUtcTimestamp(),
      },
    ];

    const exported = await buildSingleResumeBackupExport({
      resume,
      sourceOverride: override,
      preferences,
    });

    expect(exported.artifact.filename.endsWith('-backup.json')).toBe(true);
    expect(exported.artifact.mimeType).toBe('application/json;charset=utf-8');

    // Decode UTF-8 bytes and parse back through strict schema
    const decodedJson = new TextDecoder('utf-8', { fatal: true }).decode(exported.artifact.bytes);
    const roundTripped = backupEnvelopeSchema.parse(JSON.parse(decodedJson));

    expect(roundTripped.scope).toBe('single-resume');
    expect(roundTripped.plaintextWarning).toBe(PLAINTEXT_BACKUP_WARNING);
    expect(roundTripped.payload.resumes).toEqual([resume]);
    expect(roundTripped.payload.sourceOverrides).toEqual([override]);
    expect(roundTripped.payload.preferences).toEqual(preferences);
    expect(roundTripped.payload.resumes[0]?.contact.fullName).toBe('Renée Müller — 田中太郎');
    expect(roundTripped.payload.sourceOverrides[0]?.source).toContain('Résumé — 東京');
    expect(await computeBackupPayloadHash(roundTripped.payload)).toBe(roundTripped.payloadSha256);
  });

  it('rejects a mismatched sourceOverride resumeId', async () => {
    const resume = createEmptyResumeDocument('Mismatch Test');
    const mismatchedOverride = {
      resumeId: createId(),
      mode: 'custom' as const,
      detached: true as const,
      source: '% custom',
      baseRevision: 1,
      baseHash: 'b'.repeat(64),
      updatedAt: nowUtcTimestamp(),
    };

    await expect(
      buildSingleResumeBackupExport({ resume, sourceOverride: mismatchedOverride }),
    ).rejects.toThrow(/resumeId/);
  });
});
