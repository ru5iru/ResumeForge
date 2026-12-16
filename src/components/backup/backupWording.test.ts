import { describe, expect, it } from 'vitest';
import { buildFullBackupExport, buildRestorePreview } from '../../modules/backup';
import { createEmptyResumeDocument } from '../../modules/core';
import {
  describeRestoreModeImpact,
  formatBackupParseError,
  formatBackupScopeLabel,
} from './backupWording';

describe('backupWording (RF-236)', () => {
  it('maps every backup parse error code to plain-language guidance without raw parser jargon', () => {
    const malformed = formatBackupParseError('INVALID_JSON');
    expect(malformed).not.toMatch(/Unexpected token/i);
    expect(malformed).toMatch(/\.json backup file exported from ResumeForge/i);

    const wrongFormat = formatBackupParseError('UNSUPPORTED_FORMAT');
    expect(wrongFormat).not.toContain('resumeforge-backup');
    expect(wrongFormat).toMatch(/not a ResumeForge backup/i);

    const oversized = formatBackupParseError('OVERSIZED_BACKUP');
    expect(oversized).toMatch(/too large/i);

    const hashMismatch = formatBackupParseError('PAYLOAD_HASH_MISMATCH');
    expect(hashMismatch).toMatch(/modified or incomplete/i);
  });

  it('formats scope labels and per-mode impact summaries in plain language', async () => {
    expect(formatBackupScopeLabel('full-backup')).toBe('Full backup');
    expect(formatBackupScopeLabel('single-resume')).toBe('Single resume backup');

    const local = createEmptyResumeDocument('Local CV');
    const incomingConflict = { ...structuredClone(local), title: 'Incoming CV' };
    const incomingNew = createEmptyResumeDocument('New CV');
    const exported = await buildFullBackupExport({ resumes: [incomingConflict, incomingNew] });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const preview = buildRestorePreview(exported.envelope, [local]);
    expect(describeRestoreModeImpact(preview, 'merge-keep-existing')).toContain(
      'Will add 1 new resume(s), keep 1 existing local copy(ies) unchanged, and erase nothing.',
    );
    expect(describeRestoreModeImpact(preview, 'merge-overwrite-conflicts')).toContain(
      'Will add 1 new resume(s), replace 1 conflicting local resume(s)',
    );
    expect(describeRestoreModeImpact(preview, 'replace-all')).toContain(
      'Will erase all 1 resume(s) currently stored in this browser and replace them with the 2 resume(s)',
    );
  });
});
