import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, type Sha256Hex } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { ATS_VALIDATION_DISCLAIMER } from '../../modules/validation';
import { compileResumeToLocalPdf } from '../preview';
import { AtsValidationPanel } from './AtsValidationPanel';
import { runLocalAtsValidation } from './runLocalAtsValidation';

const SAMPLE_HASH = 'b'.repeat(64) as Sha256Hex;

describe('runLocalAtsValidation & AtsValidationPanel integration (RF-163)', () => {
  it('runs local ATS checks on a compiled PDF and renders extracted reading-order text with disclaimer', async () => {
    const doc = createEmptyResumeDocument('ATS Integration Resume');
    doc.contact.fullName = 'Alex Rivera';
    doc.contact.email = 'alex.rivera@example.invalid';
    doc.summary = 'Systems engineer building offline-first tools.';

    const rendered = defaultTemplateRegistry.render(doc);
    expect(rendered.ok).toBe(true);
    if (!rendered.ok) return;

    const compiled = await compileResumeToLocalPdf({
      document: doc,
      target: {
        resumeId: doc.id,
        revision: doc.revision,
        sourceHash: SAMPLE_HASH,
        templateId: doc.layout.templateId,
        templateVersion: rendered.value.templateVersion,
      },
      source: rendered.value.source,
      mode: 'generated',
    });
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const aggregated = await runLocalAtsValidation({
      resume: doc,
      artifact: compiled.artifact,
      sourceMode: 'generated',
    });

    expect(aggregated.disclaimer).toBe(ATS_VALIDATION_DISCLAIMER);
    expect(aggregated.extractedText?.fullText).toContain('Alex Rivera');
    expect(aggregated.statusCounts.not_assessed).toBeGreaterThanOrEqual(1);

    const html = renderToStaticMarkup(<AtsValidationPanel aggregated={aggregated} />);
    expect(html).toContain('data-slot="ats-validation-panel"');
    expect(html).toContain(ATS_VALIDATION_DISCLAIMER);
    expect(html).toContain('Alex Rivera');
  });

  it('handles malformed PDF bytes gracefully without throwing', async () => {
    const doc = createEmptyResumeDocument('Malformed PDF Test');
    const aggregated = await runLocalAtsValidation({
      resume: doc,
      artifact: {
        jobId: 'bad-pdf',
        resumeId: doc.id,
        revision: doc.revision,
        sourceHash: SAMPLE_HASH,
        templateId: doc.layout.templateId,
        templateVersion: '1.0.0',
        pdf: new Uint8Array([1, 2, 3, 4]),
        log: '',
        compiledAt: '2026-12-10T00:00:00Z',
      },
      sourceMode: 'generated',
    });

    expect(aggregated.statusCounts.fail).toBeGreaterThanOrEqual(1);
    expect(aggregated.extractedText).toBeNull();
  });
});
