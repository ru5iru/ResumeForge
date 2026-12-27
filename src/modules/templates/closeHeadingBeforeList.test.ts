import { describe, expect, it } from 'vitest';
import { closeHeadingBeforeList } from './sectionRenderer';

const heading = '{\\large Languages}\\\\[-0.35em]\n\\rule{\\linewidth}{0.6pt}\\\\[0.35em]';

describe('closeHeadingBeforeList (RF-330)', () => {
  it('closes the heading paragraph when a list follows', () => {
    const out = closeHeadingBeforeList(
      heading,
      '{\\setlength{\\topsep}{2pt}\\begin{itemize}\n\\item A\n\\end{itemize}}',
    );
    expect(out.endsWith('\\rule{\\linewidth}{0.6pt}\\par')).toBe(true);
    expect(out).toContain('\\\\[-0.35em]');
  });

  it('leaves the heading alone for text bodies and plain headings', () => {
    expect(closeHeadingBeforeList(heading, '\\textbf{Languages:} A')).toBe(heading);
    expect(closeHeadingBeforeList('\\section*{Languages}', '\\begin{itemize}\\end{itemize}')).toBe(
      '\\section*{Languages}',
    );
  });
});
