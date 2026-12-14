import { describe, expect, it, vi } from 'vitest';
import { parseBackupJson } from '../../modules/backup';
import { createEmptyResumeDocument } from '../../modules/core';
import type { DownloadableFileArtifact } from '../../modules/export';
import { exportSingleResumeBackup, type SingleResumeBackupDeps } from './singleResumeBackupAction';

function deps(overrides: Partial<SingleResumeBackupDeps> = {}): {
  deps: SingleResumeBackupDeps;
  downloads: DownloadableFileArtifact[];
} {
  const resume = createEmptyResumeDocument('José Müller Backend');
  const downloads: DownloadableFileArtifact[] = [];
  return {
    downloads,
    deps: {
      getResume: vi.fn().mockResolvedValue({ ok: true, value: resume }),
      getOverride: vi.fn().mockResolvedValue({ ok: true, value: null }),
      listSnapshots: vi.fn().mockResolvedValue({ ok: true, value: [] }),
      download: (artifact) => {
        downloads.push(artifact);
      },
      ...overrides,
    },
  };
}

describe('exportSingleResumeBackup (RF-206)', () => {
  it('downloads a valid single-resume backup that the restore parser accepts', async () => {
    const { deps: d, downloads } = deps();
    const outcome = await exportSingleResumeBackup('any-id', d);
    expect(outcome.ok).toBe(true);
    expect(downloads).toHaveLength(1);
    expect(downloads[0]?.filename).toMatch(/-backup\.json$/);

    const json = new TextDecoder().decode(downloads[0]?.bytes);
    const parsed = await parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    expect(json).toContain('José Müller Backend');
    expect(json).toContain('"scope": "single-resume"');
  });

  it.each([
    ['resume', 'getResume'],
    ['LaTeX source', 'getOverride'],
    ['saved versions', 'listSnapshots'],
  ] as const)('reports a failed %s read and downloads nothing', async (label, key) => {
    const { deps: d, downloads } = deps({
      [key]: vi.fn().mockResolvedValue({ ok: false, error: { kind: 'storage', message: 'boom' } }),
    });
    const outcome = await exportSingleResumeBackup('any-id', d);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.message).toContain('boom');
      expect(outcome.message.toLowerCase()).toContain(label.split(' ')[0]!.toLowerCase());
    }
    expect(downloads).toHaveLength(0);
  });

  it('turns an unexpected exception into a message instead of throwing', async () => {
    const { deps: d } = deps({
      download: () =>
        void (() => {
          throw new Error('disk full');
        })(),
    });
    const outcome = await exportSingleResumeBackup('any-id', d);
    expect(outcome).toEqual({ ok: false, message: 'Backup failed: disk full' });
  });
});
