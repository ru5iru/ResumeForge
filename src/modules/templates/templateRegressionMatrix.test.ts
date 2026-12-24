import { describe, expect, it } from 'vitest';
import { BUILTIN_TEMPLATES } from './defaultRegistry';
import { findForbiddenClipOrShrinkMacros } from './overflowHandling';
import { MATRIX_SCENARIOS, OPTION_EXTREME_SCENARIOS } from './templateMatrixScenarios';

const ALL_SCENARIOS = [...MATRIX_SCENARIOS, ...OPTION_EXTREME_SCENARIOS] as const;

describe(`Template regression matrix (RF-098, RF-266, RF-274): ${BUILTIN_TEMPLATES.length} registered templates × ${ALL_SCENARIOS.length} scenarios`, () => {
  for (const template of BUILTIN_TEMPLATES) {
    describe(`template: ${template.metadata.id}@${template.metadata.version}`, () => {
      for (const scenario of ALL_SCENARIOS) {
        it(`renders deterministically and preserves anchors for ${scenario.name}`, () => {
          const doc = scenario.buildDocument();
          const first = template.render(doc);
          const second = template.render(doc);

          // Determinism
          expect(first.source).toBe(second.source);

          // Valid LaTeX document boundaries & Unicode extraction setup
          expect(first.source).toContain('\\usepackage[T1]{fontenc}');
          expect(first.source).toContain('\\usepackage[utf8]{inputenc}');
          expect(first.source).toContain('\\pdfgentounicode=1');
          expect(first.source.match(/\\begin\{document\}/g)).toHaveLength(1);
          expect(first.source.match(/\\end\{document\}/g)).toHaveLength(1);
          // Photo and column layouts place text in minipages, which wrap and never clip.
          expect(
            findForbiddenClipOrShrinkMacros(
              first.source,
              template.metadata.supportsPhoto ? ['\\begin{minipage}'] : [],
            ),
          ).toEqual([]);

          // Expected anchors in exact sequential reading order. Two-column templates keep the
          // order inside each column instead (see photoSidebarTemplate.test.ts), so here they
          // only need every anchor present.
          let lastIndex = -1;
          for (const anchor of scenario.expectedAnchorsInOrder) {
            const idx = first.source.indexOf(
              anchor,
              template.metadata.singleColumn ? lastIndex + 1 : 0,
            );
            expect(
              idx,
              `Template ${template.metadata.id} missing ordered anchor "${anchor}" in ${scenario.name}`,
            ).toBeGreaterThan(template.metadata.singleColumn ? lastIndex : -1);
            lastIndex = idx;
          }

          // Forbidden substrings absent
          for (const forbidden of scenario.forbiddenSubstrings) {
            expect(
              first.source,
              `Template ${template.metadata.id} emitted forbidden "${forbidden}" in ${scenario.name}`,
            ).not.toContain(forbidden);
          }
        });
      }
    });
  }
});
