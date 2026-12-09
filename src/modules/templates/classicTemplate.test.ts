import { describe, expect, it } from 'vitest';
import { classicTemplate } from './classicTemplate';
import { createSyntheticFullResumeFixture, EXPECTED_FIXTURE_ANCHORS } from './templateTestFixture';

describe('classicTemplate (RF-091)', () => {
  it('renders original single-column classic LaTeX source with all expected anchors in exact order', () => {
    const fixture = createSyntheticFullResumeFixture();
    const rendered = classicTemplate.render(fixture);

    expect(rendered.templateId).toBe('classic');
    expect(rendered.templateVersion).toBe('1.0.0');
    expect(rendered.engine).toBe('pdflatex');
    expect(rendered.source).toContain('\\documentclass[11pt,a4paper]{article}');
    expect(rendered.source).toContain('\\pdfgentounicode=1');
    expect(rendered.source).toContain('\\begin{document}');
    expect(rendered.source).toContain('\\end{document}');
    // Single-column ATS rule: no complex tables or multicols
    expect(rendered.source).not.toContain('\\begin{tabular}');
    expect(rendered.source).not.toContain('\\begin{multicols}');

    let lastIndex = -1;
    for (const anchor of EXPECTED_FIXTURE_ANCHORS) {
      const idx = rendered.source.indexOf(anchor, lastIndex + 1);
      expect(idx, `Missing anchor in order: ${anchor}`).toBeGreaterThan(lastIndex);
      lastIndex = idx;
    }
  });
});
