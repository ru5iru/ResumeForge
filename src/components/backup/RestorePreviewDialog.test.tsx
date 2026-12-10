import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildFullBackupExport,
  buildRestorePreview,
  canExecuteRestore,
} from '../../modules/backup';
import { createEmptyResumeDocument } from '../../modules/core';
import { RestorePreviewDialog } from './RestorePreviewDialog';

describe('RestorePreviewDialog & restorePreview (RF-134)', () => {
  it('computes accurate counts and conflicts without mutating existing data and blocks restore until explicit confirmation', async () => {
    const existingShared = createEmptyResumeDocument('Local Staff Resume');
    const incomingShared = {
      ...structuredClone(existingShared),
      title: 'Backup Staff Resume',
      revision: 3,
    };
    const incomingNew = createEmptyResumeDocument('Brand New Resume');

    const exported = await buildFullBackupExport({
      resumes: [incomingShared, incomingNew],
    });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const existingBefore = structuredClone([existingShared]);
    const preview = buildRestorePreview(exported.envelope, [existingShared]);

    // Existing data must be completely untouched by preview
    expect([existingShared]).toEqual(existingBefore);
    expect(preview.counts.resumes).toBe(2);
    expect(preview.counts.newResumes).toBe(1);
    expect(preview.counts.conflictingResumes).toBe(1);
    expect(preview.conflicts).toHaveLength(1);
    expect(preview.conflicts[0]?.resumeId).toBe(existingShared.id);
    expect(preview.conflicts[0]?.incomingTitle).toBe('Backup Staff Resume');
    expect(preview.conflicts[0]?.existingTitle).toBe('Local Staff Resume');
    expect(preview.requiresExplicitConfirmation).toBe(true);

    // Hard confirmation guard: blocked unless explicitConfirmation === true
    expect(canExecuteRestore(preview, 'merge-keep-existing', false)).toBe(false);
    expect(canExecuteRestore(preview, null, true)).toBe(false);
    expect(canExecuteRestore(null, 'replace-all', true)).toBe(false);
    expect(canExecuteRestore(preview, 'merge-keep-existing', true)).toBe(true);
    expect(canExecuteRestore(preview, 'replace-all', true)).toBe(true);
  });

  it('renders counts, conflict details, merge/replace choices, and a disabled Confirm restore button until confirmed', async () => {
    const existing = createEmptyResumeDocument('Local Copy');
    const incoming = { ...structuredClone(existing), title: 'Incoming Copy', revision: 2 };
    const exported = await buildFullBackupExport({ resumes: [incoming] });
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;

    const preview = buildRestorePreview(exported.envelope, [existing]);
    const html = renderToStaticMarkup(
      <RestorePreviewDialog
        preview={preview}
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />,
    );

    expect(html).toContain('data-slot="restore-preview"');
    expect(html).toContain('data-slot="restore-counts"');
    expect(html).toContain('data-slot="restore-conflicts"');
    expect(html).toContain('Incoming Copy');
    expect(html).toContain('Local Copy');
    expect(html).toContain('value="merge-keep-existing"');
    expect(html).toContain('value="merge-overwrite-conflicts"');
    expect(html).toContain('value="replace-all"');
    expect(html).toMatch(/disabled=""[^>]*>Confirm restore<\/button>/);
  });
});
