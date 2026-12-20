import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId, type VersionSnapshot } from '../core';
import { buildFullBackupExport } from './fullBackupExport';

function makeSnapshot(resumeId: string, index: number, padding = ''): VersionSnapshot {
  const doc = createEmptyResumeDocument(`Resume ${index}`);
  const ts = `2026-01-${String((index % 28) + 1).padStart(2, '0')}T${String(index % 24).padStart(2, '0')}:00:00.000Z`;
  return {
    id: createId(),
    resumeId,
    revision: index + 1,
    sourceMode: 'generated',
    label: `Snapshot ${index}`,
    createdAt: ts,
    document: {
      ...doc,
      id: resumeId,
      revision: index + 1,
      ...(padding ? { summary: padding } : {}),
    },
  };
}

describe('RF-284: full backup honesty when history exceeds version or size caps', () => {
  it('omits oldest versions beyond maxVersions and reports exact omitted count and per-resume export guidance', async () => {
    const resume = createEmptyResumeDocument('History Heavy CV');
    const versions = Array.from({ length: 12 }, (_, idx) => makeSnapshot(resume.id, idx));

    const outcome = await buildFullBackupExport({
      resumes: [resume],
      versions,
      maxVersions: 5,
    });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    expect(outcome.envelope.payload.versions).toHaveLength(5);
    expect(outcome.omittedVersionCount).toBe(7);
    expect(outcome.omissionReasons.some((r) => r.includes('Omitted 7 oldest version'))).toBe(true);
    expect(outcome.omissionReasons.some((r) => /Export individual resumes/i.test(r))).toBe(true);
  });

  it('trims oldest versions to fit within maxBackupBytes and reports exact omitted count', async () => {
    const resume = createEmptyResumeDocument('Size Cap CV');
    const versions = Array.from({ length: 6 }, (_, idx) =>
      makeSnapshot(resume.id, idx, 'A'.repeat(2500)),
    );

    const outcome = await buildFullBackupExport({
      resumes: [resume],
      versions,
      maxBackupBytes: 12_000,
    });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    expect(outcome.artifact.byteLength).toBeLessThanOrEqual(12_000);
    expect(outcome.omittedVersionCount).toBeGreaterThan(0);
    expect(outcome.omissionReasons.some((r) => /size cap/i.test(r))).toBe(true);
    expect(outcome.omissionReasons.some((r) => /Export individual resumes/i.test(r))).toBe(true);
  });

  it('returns BACKUP_TOO_LARGE telling the user to export per resume when even zero versions exceed maxBackupBytes', async () => {
    const resume = {
      ...createEmptyResumeDocument('Huge Base CV'),
      summary: 'X'.repeat(4500),
    };

    const outcome = await buildFullBackupExport({
      resumes: [resume],
      versions: [],
      maxBackupBytes: 2_000,
    });

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;

    expect(outcome.code).toBe('BACKUP_TOO_LARGE');
    expect(outcome.message).toMatch(/Export individual resumes/i);
  });
});
