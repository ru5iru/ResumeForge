import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PLAINTEXT_BACKUP_WARNING } from '../../modules/backup';
import { SettingsWorkspace } from './SettingsWorkspace';

describe('SettingsWorkspace (RF-164)', () => {
  it('renders offline readiness, plaintext backup warning, export/import controls, and storage settings', () => {
    const html = renderToStaticMarkup(<SettingsWorkspace />);

    expect(html).toContain('data-slot="settings-workspace"');
    expect(html).toContain('data-slot="offline-readiness-indicator"');
    expect(html).toContain('data-slot="backup-restore-section"');
    expect(html).toContain(PLAINTEXT_BACKUP_WARNING);
    expect(html).toContain('Export full backup (JSON)');
    expect(html).toContain('Import backup (.json)');
    expect(html).toContain('data-slot="storage-settings-panel"');
    expect(html).toContain('Delete all local data');
  });
});
