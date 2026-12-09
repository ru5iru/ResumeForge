import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, createId } from '../../modules/core';
import {
  aggregateValidationReport,
  ATS_VALIDATION_DISCLAIMER,
  type ExtractedPdfText,
} from '../../modules/validation';
import { AtsValidationPanel } from './AtsValidationPanel';
import { FORBIDDEN_ATS_CLAIM_PATTERNS } from './validationPanelModel';

describe('AtsValidationPanel (RF-128)', () => {
  it('renders report checks, extracted text in page order, and disclaimer with zero universal ATS guarantee or ranking claims', () => {
    const base = createEmptyResumeDocument('Panel Resume');
    const resume = {
      ...base,
      contact: {
        ...base.contact,
        fullName: 'Ada Lovelace',
        email: 'ada@example.com',
      },
      experience: [
        {
          id: createId(),
          role: 'Lead Engineer',
          company: 'Engine Corp',
          current: true,
          bullets: [{ id: createId(), text: 'Designed local PDF validation.' }],
        },
      ],
    };

    const extracted: ExtractedPdfText = {
      pageCount: 2,
      pages: [
        {
          pageNumber: 1,
          width: 612,
          height: 792,
          items: [
            { text: 'Ada Lovelace', x: 54, y: 720, width: 120, height: 14, hasEOL: true },
            { text: 'ada@example.com', x: 54, y: 700, width: 120, height: 11, hasEOL: true },
          ],
          text: 'Ada Lovelace\nada@example.com\nExperience\nLead Engineer — Engine Corp',
        },
        {
          pageNumber: 2,
          width: 612,
          height: 792,
          items: [
            {
              text: 'Designed local PDF validation.',
              x: 54,
              y: 720,
              width: 210,
              height: 11,
              hasEOL: true,
            },
          ],
          text: 'Designed local PDF validation.',
        },
      ],
      fullText:
        'Ada Lovelace\nada@example.com\nExperience\nLead Engineer — Engine Corp\n\nDesigned local PDF validation.',
      totalNonWhitespaceChars: 88,
    };

    const aggregated = aggregateValidationReport({
      resume,
      pdfHash: 'b'.repeat(64),
      sourceMode: 'generated',
      extractionResult: { ok: true, extracted },
    });

    const html = renderToStaticMarkup(<AtsValidationPanel aggregated={aggregated} />);

    expect(html).toContain('data-slot="ats-validation-panel"');
    expect(html).toContain('data-slot="ats-validation-disclaimer"');
    expect(html).toContain(ATS_VALIDATION_DISCLAIMER);
    expect(html).toContain('data-slot="ats-validation-checks"');
    expect(html).toContain('data-slot="ats-extracted-text-inspector"');
    expect(html).toContain('Page 1');
    expect(html).toContain('Page 2');
    expect(html).toContain('Designed local PDF validation.');
    expect(html).toContain('Evidence');
    expect(html).toContain('Limitation');
    expect(html).toContain('Corrective action');

    // Must never make universal ATS pass guarantees or hiring rank claims
    for (const pattern of FORBIDDEN_ATS_CLAIM_PATTERNS) {
      expect(html).not.toMatch(pattern);
    }
  });

  it('renders a clear empty state when no report has been generated yet', () => {
    const html = renderToStaticMarkup(<AtsValidationPanel aggregated={null} />);
    expect(html).toContain('Compile a PDF to run local ATS technical readability checks');
  });
});
