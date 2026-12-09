import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { createCustomSourceOverride } from './customSourceModel';
import { evaluateTemplateChangeGuard, resolveDivergenceAction } from './divergenceGuardModel';
import { SourceDivergenceGuard } from './SourceDivergenceGuard';

const HASH_CLASSIC = 'a'.repeat(64);
const HASH_MODERN = 'b'.repeat(64);

describe('SourceDivergenceGuard & divergenceGuardModel (RF-111)', () => {
  it('prevents a template change from silently overwriting an active custom override', () => {
    const resume = createEmptyResumeDocument('Template Guard Resume');
    const customTex =
      '\\documentclass{article}\n% My hand-tuned layout\n\\begin{document}Hi\\end{document}';
    const override = createCustomSourceOverride(resume, customTex, HASH_CLASSIC);

    const modernGenerated =
      '\\documentclass{article}\n% Modern template\n\\begin{document}Generated\\end{document}';
    const guard = evaluateTemplateChangeGuard(
      override,
      resume.revision,
      modernGenerated,
      HASH_MODERN,
    );

    expect(guard.requiresConfirmation).toBe(true);
    expect(guard.diverged).toBe(true);
    expect(guard.activeSource).toBe(customTex);
    expect(guard.preservedOverride).toEqual(override);

    // Without an override, template change updates generated source directly.
    const noOverride = evaluateTemplateChangeGuard(
      null,
      resume.revision,
      modernGenerated,
      HASH_MODERN,
    );
    expect(noOverride.requiresConfirmation).toBe(false);
    expect(noOverride.activeSource).toBe(modernGenerated);
  });

  it('supports keep-custom, regenerate-custom, and return-to-generated resolution actions', () => {
    const resume = createEmptyResumeDocument('Resolution Test');
    const customTex = '% hand-edited custom LaTeX';
    const override = createCustomSourceOverride(resume, customTex, HASH_CLASSIC);
    const regeneratedTex = '% freshly generated modern LaTeX';

    const kept = resolveDivergenceAction('keep-custom', {
      currentRevision: resume.revision + 1,
      override,
      latestGeneratedSource: regeneratedTex,
      latestGeneratedHash: HASH_MODERN,
    });
    expect(kept.mode).toBe('custom');
    expect(kept.activeSource).toBe(customTex);
    expect(kept.nextOverride?.baseRevision).toBe(resume.revision + 1);
    expect(kept.nextOverride?.baseHash).toBe(HASH_MODERN);

    const regenerated = resolveDivergenceAction('regenerate-custom', {
      currentRevision: resume.revision + 1,
      override,
      latestGeneratedSource: regeneratedTex,
      latestGeneratedHash: HASH_MODERN,
    });
    expect(regenerated.mode).toBe('custom');
    expect(regenerated.activeSource).toBe(regeneratedTex);
    expect(regenerated.nextOverride?.source).toBe(regeneratedTex);
    expect(regenerated.nextOverride?.baseHash).toBe(HASH_MODERN);

    const returned = resolveDivergenceAction('return-to-generated', {
      currentRevision: resume.revision + 1,
      override,
      latestGeneratedSource: regeneratedTex,
      latestGeneratedHash: HASH_MODERN,
    });
    expect(returned.mode).toBe('generated');
    expect(returned.activeSource).toBe(regeneratedTex);
    expect(returned.nextOverride).toBeNull();
  });

  it('renders all three divergence resolution actions when diverged and hides when aligned', () => {
    const hiddenHtml = renderToStaticMarkup(
      <SourceDivergenceGuard diverged={false} onResolve={() => undefined} />,
    );
    expect(hiddenHtml).toBe('');

    const visibleHtml = renderToStaticMarkup(
      <SourceDivergenceGuard diverged reason="template-change" onResolve={() => undefined} />,
    );
    expect(visibleHtml).toContain('data-slot="source-divergence-guard"');
    expect(visibleHtml).toContain('Keep custom source');
    expect(visibleHtml).toContain('Regenerate into custom');
    expect(visibleHtml).toContain('Return to generated mode');
  });
});
