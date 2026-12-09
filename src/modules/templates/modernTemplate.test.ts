import { describe, expect, it } from 'vitest';
import { classicTemplate } from './classicTemplate';
import { modernTemplate } from './modernTemplate';
import { createSyntheticFullResumeFixture, EXPECTED_FIXTURE_ANCHORS } from './templateTestFixture';

describe('modernTemplate (RF-092)', () => {
  it('renders original single-column modern sans-serif source with full extraction parity to Classic', () => {
    const fixture = createSyntheticFullResumeFixture();
    const classicRendered = classicTemplate.render(fixture);
    const modernRendered = modernTemplate.render(fixture);

    expect(modernRendered.templateId).toBe('modern');
    expect(modernRendered.templateVersion).toBe('1.0.0');
    expect(modernRendered.engine).toBe('pdflatex');
    expect(modernRendered.source).toContain('\\renewcommand{\\familydefault}{\\sfdefault}');
    expect(modernRendered.source).not.toBe(classicRendered.source);
    expect(modernRendered.source).not.toContain('\\begin{tabular}');
    expect(modernRendered.source).not.toContain('\\begin{multicols}');

    // Exact anchor extraction parity with Classic
    let lastIndex = -1;
    for (const anchor of EXPECTED_FIXTURE_ANCHORS) {
      const idx = modernRendered.source.indexOf(anchor, lastIndex + 1);
      expect(idx, `Missing anchor in Modern: ${anchor}`).toBeGreaterThan(lastIndex);
      lastIndex = idx;
    }
  });
});
