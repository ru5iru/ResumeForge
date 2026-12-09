import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CompiledPreviewArtifact, CompileTargetKey } from '../../modules/compiler';
import { createMinimalSamplePdfBytes } from './pdfViewerModel';
import { PreviewCompilePane } from './PreviewCompilePane';
import {
  canExportCompiledPdf,
  evaluatePreviewFreshness,
  getPreviewStatusLabel,
  OUTDATED_PREVIEW_BANNER_MESSAGE,
} from './previewCompileModel';

function makeTarget(overrides: Partial<CompileTargetKey> = {}): CompileTargetKey {
  return {
    resumeId: 'resume-1',
    revision: 3,
    templateId: 'classic',
    templateVersion: '1.0.0',
    sourceHash: 'hash-v3',
    ...overrides,
  };
}

function makeArtifact(target: CompileTargetKey): CompiledPreviewArtifact {
  return {
    ...target,
    jobId: 'job-1',
    pdf: createMinimalSamplePdfBytes('Preview Test'),
    log: '',
    compiledAt: '2026-12-09T00:00:00Z',
  };
}

describe('PreviewCompilePane & previewCompileModel (RF-108)', () => {
  it('detects none, current, and outdated preview freshness and blocks mismatched PDF export', () => {
    const currentTarget = makeTarget();
    const artifact = makeArtifact(currentTarget);

    expect(evaluatePreviewFreshness(null, currentTarget)).toBe('none');
    expect(canExportCompiledPdf(null, currentTarget, 'idle')).toBe(false);

    expect(evaluatePreviewFreshness(artifact, currentTarget)).toBe('current');
    expect(canExportCompiledPdf(artifact, currentTarget, 'succeeded')).toBe(true);
    expect(canExportCompiledPdf(artifact, currentTarget, 'compiling')).toBe(false);

    // Any change in source hash, revision, template, or templateVersion marks preview outdated and blocks export.
    const editedSourceTarget = makeTarget({ sourceHash: 'hash-v4' });
    expect(evaluatePreviewFreshness(artifact, editedSourceTarget)).toBe('outdated');
    expect(canExportCompiledPdf(artifact, editedSourceTarget, 'succeeded')).toBe(false);

    const switchedTemplateTarget = makeTarget({ templateId: 'modern' });
    expect(evaluatePreviewFreshness(artifact, switchedTemplateTarget)).toBe('outdated');
    expect(canExportCompiledPdf(artifact, switchedTemplateTarget, 'succeeded')).toBe(false);

    const bumpedRevisionTarget = makeTarget({ revision: 4 });
    expect(evaluatePreviewFreshness(artifact, bumpedRevisionTarget)).toBe('outdated');
    expect(canExportCompiledPdf(artifact, bumpedRevisionTarget, 'succeeded')).toBe(false);

    expect(getPreviewStatusLabel('compiling', 'outdated')).toBe('Compiling PDF…');
    expect(getPreviewStatusLabel('failed', 'outdated')).toContain('last successful preview');
  });

  it('renders outdated banner and disables Export PDF when artifact does not match active source', () => {
    const oldArtifact = makeArtifact(makeTarget({ sourceHash: 'hash-old' }));
    const activeTarget = makeTarget({ sourceHash: 'hash-new' });

    const html = renderToStaticMarkup(
      <PreviewCompilePane
        expectedTarget={activeTarget}
        lastSuccessfulArtifact={oldArtifact}
        compileStatus="failed"
        errorMessage="LaTeX compilation failed."
        diagnostics={[
          {
            id: 'diag-1',
            severity: 'error',
            line: 14,
            message: 'Undefined control sequence.',
            rawExcerpt: '! Undefined control sequence.',
          },
        ]}
        onCompile={() => undefined}
        onCancel={() => undefined}
      />,
    );

    expect(html).toContain('data-freshness="outdated"');
    expect(html).toContain('data-slot="outdated-preview-banner"');
    expect(html).toContain(OUTDATED_PREVIEW_BANNER_MESSAGE);
    expect(html).toContain('Undefined control sequence.');
    expect(html).toContain('(line 14)');
    expect(html).toMatch(/disabled=""[^>]*>Export PDF<\/button>/);
  });

  it('enables Export PDF when artifact matches active source and enables Cancel only while compiling', () => {
    const activeTarget = makeTarget();
    const currentArtifact = makeArtifact(activeTarget);

    const upToDateHtml = renderToStaticMarkup(
      <PreviewCompilePane
        expectedTarget={activeTarget}
        lastSuccessfulArtifact={currentArtifact}
        compileStatus="succeeded"
        onCompile={() => undefined}
        onCancel={() => undefined}
      />,
    );

    expect(upToDateHtml).toContain('data-freshness="current"');
    expect(upToDateHtml).toContain('Preview up to date');
    expect(upToDateHtml).not.toContain('data-slot="outdated-preview-banner"');
    expect(upToDateHtml).not.toMatch(/disabled=""[^>]*>Export PDF<\/button>/);
    expect(upToDateHtml).toMatch(/disabled=""[^>]*>Cancel<\/button>/);

    const compilingHtml = renderToStaticMarkup(
      <PreviewCompilePane
        expectedTarget={activeTarget}
        lastSuccessfulArtifact={currentArtifact}
        compileStatus="compiling"
        onCompile={() => undefined}
        onCancel={() => undefined}
      />,
    );

    expect(compilingHtml).toContain('Compiling PDF…');
    expect(compilingHtml).toMatch(/disabled=""[^>]*>Compile PDF<\/button>/);
    expect(compilingHtml).not.toMatch(/disabled=""[^>]*>Cancel<\/button>/);
    expect(compilingHtml).toMatch(/disabled=""[^>]*>Export PDF<\/button>/);
  });
});
