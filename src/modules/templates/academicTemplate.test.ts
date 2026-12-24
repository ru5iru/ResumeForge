import { describe, expect, it } from 'vitest';
import { TEMPLATE_IDS } from '../core';
import { academicTemplate } from './academicTemplate';
import { defaultTemplateRegistry } from './defaultRegistry';
import { createSyntheticFullResumeFixture, EXPECTED_FIXTURE_ANCHORS } from './templateTestFixture';

describe('academicTemplate & defaultTemplateRegistry (RF-094)', () => {
  it('renders optional sections and numbered publications with zero complex tables and full anchor parity', () => {
    const fixture = createSyntheticFullResumeFixture();
    const rendered = academicTemplate.render(fixture);

    expect(rendered.templateId).toBe('academic');
    expect(rendered.templateVersion).toBe('1.0.0');
    expect(rendered.engine).toBe('pdflatex');
    expect(rendered.source).toContain('\\begin{enumerate}');
    expect(rendered.source).toContain('Deterministic Document Pipelines in the Browser, 2026');
    expect(rendered.source).toContain('US-SYN-884422');
    expect(rendered.source).not.toContain('\\begin{tabular}');
    expect(rendered.source).not.toContain('\\begin{multicols}');
    expect(rendered.source).not.toContain('\\begin{minipage}');

    let lastIndex = -1;
    for (const anchor of EXPECTED_FIXTURE_ANCHORS) {
      const idx = rendered.source.indexOf(anchor, lastIndex + 1);
      expect(idx, `Missing anchor in Academic: ${anchor}`).toBeGreaterThan(lastIndex);
      lastIndex = idx;
    }
  });

  it('registers every built-in single-column template (schema TEMPLATE_IDS) in defaultTemplateRegistry', () => {
    const metadataList = defaultTemplateRegistry.list();
    expect(metadataList.map((m) => m.id)).toEqual([...TEMPLATE_IDS]);
    for (const meta of metadataList) {
      // Only the sidebar template is two-column; all others read as one column.
      expect(meta.singleColumn).toBe(meta.id !== 'photoSidebar' && meta.id !== 'europassStyle');
      expect(meta.engine).toBe('pdflatex');
      expect(meta.version).toBe('1.0.0');
    }
  });
});
