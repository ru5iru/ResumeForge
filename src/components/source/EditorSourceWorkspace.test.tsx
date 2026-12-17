import { renderWhenReady } from '../../testing/renderWhenReady';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { buildTexDownloadArtifact } from '../../modules/export';
import type { SourceOverrideRepository } from '../../modules/storage';
import { EditorSourceWorkspace } from './EditorSourceWorkspace';

function createMockOverrideRepo(): SourceOverrideRepository {
  return {
    getOverride: vi.fn().mockResolvedValue({ ok: true, value: null }),
    saveOverride: vi.fn().mockResolvedValue({
      ok: false,
      error: { kind: 'storage', message: 'not used in static render' },
    }),
    clearOverride: vi.fn().mockResolvedValue({ ok: true, value: undefined }),
  };
}

describe('EditorSourceWorkspace (RF-161)', () => {
  it('renders generated LaTeX source and Export .tex controls for all four templates', async () => {
    for (const templateId of ['classic', 'modern', 'professional', 'academic'] as const) {
      const doc = createEmptyResumeDocument(`Sample ${templateId}`);
      doc.layout.templateId = templateId;
      doc.contact.fullName = 'Alex Rivera';

      const html = await renderWhenReady(
        <EditorSourceWorkspace document={doc} overrideRepo={createMockOverrideRepo()} />,
      );

      expect(html).toContain('data-slot="editor-source-workspace"');
      expect(html).toContain('data-source-mode="generated"');
      expect(html).toContain('Export .tex');
      expect(html).toContain('Edit custom LaTeX');
      expect(html).toContain(`${templateId} template`);
      expect(html).toContain('\\begin{document}');
      expect(html).toContain('Alex Rivera');
    }
  });

  it('produces exact UTF-8 .tex download artifact matching active source', () => {
    const tex = '\\documentclass{article}\n\\begin{document}\nAlex Rivera\n\\end{document}\n';
    const artifact = buildTexDownloadArtifact(tex, 'Senior Systems Engineer');
    expect(artifact.filename).toMatch(/^Senior-Systems-Engineer-\d{4}-\d{2}-\d{2}\.tex$/);
    expect(new TextDecoder().decode(artifact.bytes)).toBe(tex);
  });
});
