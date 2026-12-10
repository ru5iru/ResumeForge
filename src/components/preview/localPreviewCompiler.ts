import type {
  CompiledPreviewArtifact,
  CompilerDiagnostic,
  CompileTargetKey,
} from '../../modules/compiler';
import { nowUtcTimestamp, type ResumeDocument, type SourceMode } from '../../modules/core';
import { buildOrderedSourceOutline } from '../editor/sectionOrderModel';

export interface LocalCompileInput {
  readonly document: ResumeDocument;
  readonly target: CompileTargetKey;
  readonly source: string;
  readonly mode: SourceMode;
}

export type LocalCompileOutcome =
  | {
      readonly ok: true;
      readonly artifact: CompiledPreviewArtifact;
    }
  | {
      readonly ok: false;
      readonly cancelled?: boolean;
      readonly errorMessage: string;
      readonly diagnostics: readonly CompilerDiagnostic[];
    };

const FORBIDDEN_TEX_PATTERNS: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly message: string;
}> = [
  {
    pattern: /\\write18\b/i,
    message: 'Shell escape (\\write18) is disabled in ResumeForge local compilation.',
  },
  {
    pattern: /\\(?:input|include|openin)\s*\{?\s*(?:\/|[A-Za-z]:\\|\.\.)/,
    message: 'External or path-traversal file reads are blocked in sandboxed compilation.',
  },
];

function validateLatexSource(source: string): CompilerDiagnostic[] {
  const diagnostics: CompilerDiagnostic[] = [];
  const lines = source.split(/\r?\n/);

  if (source.trim().length === 0) {
    diagnostics.push({
      id: 'local-empty-source',
      severity: 'error',
      line: 1,
      message: 'LaTeX source is empty.',
      rawExcerpt: '',
    });
    return diagnostics;
  }

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? '';
    for (const rule of FORBIDDEN_TEX_PATTERNS) {
      if (rule.pattern.test(line)) {
        diagnostics.push({
          id: `local-forbidden-${idx + 1}`,
          severity: 'error',
          line: idx + 1,
          message: rule.message,
          rawExcerpt: line.trim(),
        });
      }
    }
  }

  if (!source.includes('\\begin{document}')) {
    diagnostics.push({
      id: 'local-missing-begin-doc',
      severity: 'error',
      line: 1,
      message: 'Missing \\begin{document} environment.',
      rawExcerpt: lines[0] ?? '',
    });
  }

  if (!source.includes('\\end{document}')) {
    diagnostics.push({
      id: 'local-missing-end-doc',
      severity: 'error',
      line: lines.length,
      message: 'Missing \\end{document} terminator.',
      rawExcerpt: lines[lines.length - 1] ?? '',
    });
  }

  return diagnostics;
}

interface PdfLine {
  readonly text: string;
  readonly fontSize: number;
  readonly bold?: boolean;
  readonly spaceBefore?: number;
}

function sanitizePdfAscii(text: string): string {
  return text
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfString(text: string): string {
  return sanitizePdfAscii(text).replace(/[()\\]/g, (ch) => `\\${ch}`);
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfAscii(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (current.length === 0) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines;
}

function formatPartialDate(
  date?: { readonly year: number; readonly month?: number | undefined } | undefined,
): string {
  if (!date) return '';
  if (date.month !== undefined) {
    return `${date.year}-${String(date.month).padStart(2, '0')}`;
  }
  return String(date.year);
}

function buildStructuredPdfLines(doc: ResumeDocument): PdfLine[] {
  const lines: PdfLine[] = [];
  const bodySize = Math.max(9, Math.min(12, doc.layout.fontSizePt));
  const headingSize = bodySize + 1.5;
  const maxChars = Math.max(60, Math.floor(92 - (doc.layout.marginMm - 15) * 1.4));

  const name = doc.contact.fullName.trim() || doc.title.trim() || 'Untitled Resume';
  lines.push({ text: name, fontSize: 16, bold: true });

  const contactParts = [
    doc.contact.email,
    doc.contact.phone,
    doc.contact.location,
    ...doc.contact.links.map((l) => (l.label ? `${l.label}: ${l.url}` : l.url)),
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));

  if (contactParts.length > 0) {
    for (const wrapped of wrapText(contactParts.join(' | '), maxChars)) {
      lines.push({ text: wrapped, fontSize: bodySize - 0.5 });
    }
  }

  const orderedOutline = buildOrderedSourceOutline(doc);

  for (const item of orderedOutline) {
    if (item.key === 'summary' && doc.summary && doc.summary.trim().length > 0) {
      lines.push({ text: item.heading, fontSize: headingSize, bold: true, spaceBefore: 10 });
      for (const paragraph of doc.summary.split(/\r?\n/)) {
        for (const wrapped of wrapText(paragraph, maxChars)) {
          lines.push({ text: wrapped, fontSize: bodySize });
        }
      }
    } else if (item.key === 'experience' && doc.experience.length > 0) {
      lines.push({ text: item.heading, fontSize: headingSize, bold: true, spaceBefore: 10 });
      for (const exp of doc.experience) {
        const dates = [
          formatPartialDate(exp.start),
          exp.current ? 'Present' : formatPartialDate(exp.end),
        ]
          .filter(Boolean)
          .join(' - ');
        const header = [exp.role, exp.company, exp.location, dates].filter(Boolean).join(' | ');
        if (header) {
          for (const wrapped of wrapText(header, maxChars)) {
            lines.push({ text: wrapped, fontSize: bodySize, bold: true, spaceBefore: 4 });
          }
        }
        for (const bullet of exp.bullets) {
          const wrapped = wrapText(bullet.text, maxChars - 3);
          wrapped.forEach((line, idx) => {
            lines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
          });
        }
      }
    } else if (item.key === 'education' && doc.education.length > 0) {
      lines.push({ text: item.heading, fontSize: headingSize, bold: true, spaceBefore: 10 });
      for (const edu of doc.education) {
        const dates = [formatPartialDate(edu.start), formatPartialDate(edu.end)]
          .filter(Boolean)
          .join(' - ');
        const row = [edu.institution, edu.qualification, edu.field, edu.grade, dates]
          .filter(Boolean)
          .join(' | ');
        for (const wrapped of wrapText(row, maxChars)) {
          lines.push({ text: wrapped, fontSize: bodySize, spaceBefore: 2 });
        }
      }
    } else if (item.key === 'skills' && doc.skills.length > 0) {
      lines.push({ text: item.heading, fontSize: headingSize, bold: true, spaceBefore: 10 });
      for (const cat of doc.skills) {
        const list = cat.items
          .map((i) => i.text)
          .filter(Boolean)
          .join(', ');
        const row = cat.label ? `${cat.label}: ${list}` : list;
        for (const wrapped of wrapText(row, maxChars)) {
          lines.push({ text: wrapped, fontSize: bodySize });
        }
      }
    } else if (item.key === 'projects' && doc.projects.length > 0) {
      lines.push({ text: item.heading, fontSize: headingSize, bold: true, spaceBefore: 10 });
      for (const proj of doc.projects) {
        const header = [proj.title, proj.description].filter(Boolean).join(' - ');
        if (header) {
          for (const wrapped of wrapText(header, maxChars)) {
            lines.push({ text: wrapped, fontSize: bodySize, bold: true, spaceBefore: 4 });
          }
        }
        if (proj.technologies.length > 0) {
          const techLine = `Technologies: ${proj.technologies.map((t) => t.text).join(', ')}`;
          for (const wrapped of wrapText(techLine, maxChars)) {
            lines.push({ text: wrapped, fontSize: bodySize - 0.5 });
          }
        }
        for (const bullet of proj.bullets) {
          const wrapped = wrapText(bullet.text, maxChars - 3);
          wrapped.forEach((line, idx) => {
            lines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
          });
        }
      }
    } else if (item.key === 'certifications' && doc.certifications.length > 0) {
      lines.push({ text: item.heading, fontSize: headingSize, bold: true, spaceBefore: 10 });
      for (const cert of doc.certifications) {
        const row = [cert.name, cert.issuer, formatPartialDate(cert.issued), cert.url]
          .filter(Boolean)
          .join(' | ');
        for (const wrapped of wrapText(row, maxChars)) {
          lines.push({ text: wrapped, fontSize: bodySize });
        }
      }
    } else if (
      (item.key === 'achievements' || item.key === 'languages' || item.key === 'publications') &&
      doc[item.key].length > 0
    ) {
      lines.push({ text: item.heading, fontSize: headingSize, bold: true, spaceBefore: 10 });
      for (const entry of doc[item.key]) {
        const wrapped = wrapText(entry.text, maxChars - 3);
        wrapped.forEach((line, idx) => {
          lines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
        });
      }
    } else if (item.key.startsWith('custom:')) {
      const customId = item.key.slice('custom:'.length);
      const customSection = doc.customSections.find((s) => s.id === customId);
      if (customSection && customSection.entries.length > 0) {
        lines.push({
          text: customSection.heading || item.heading,
          fontSize: headingSize,
          bold: true,
          spaceBefore: 10,
        });
        for (const entry of customSection.entries) {
          const wrapped = wrapText(entry.text, maxChars - 3);
          wrapped.forEach((line, idx) => {
            lines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
          });
        }
      }
    }
  }

  return lines;
}

function buildCustomLatexPdfLines(source: string, fontSizePt: number): PdfLine[] {
  const beginIdx = source.indexOf('\\begin{document}');
  const endIdx = source.indexOf('\\end{document}');
  const body =
    beginIdx >= 0 && endIdx > beginIdx
      ? source.slice(beginIdx + '\\begin{document}'.length, endIdx)
      : source;

  const lines: PdfLine[] = [];
  for (const rawLine of body.split(/\r?\n/)) {
    const trimmed = rawLine.replace(/%.*$/, '').trim();
    if (!trimmed) continue;
    if (/^\\(?:begin|end)\{(?:itemize|enumerate|center|tabular)\}/.test(trimmed)) continue;

    const sectionMatch = /^\\section\*?\{([^}]+)\}/.exec(trimmed);
    if (sectionMatch?.[1]) {
      lines.push({ text: sectionMatch[1], fontSize: fontSizePt + 1.5, bold: true, spaceBefore: 8 });
      continue;
    }

    const stripped = trimmed
      .replace(/^\\item\s+/, '- ')
      .replace(/\\href\{[^}]*\}\{([^}]*)\}/g, '$1')
      .replace(/\\(?:textbf|textit|emph|underline|textsc)\{([^}]*)\}/g, '$1')
      .replace(/\\(?:LARGE|Large|large|small|bfseries|mdseries)\b/g, '')
      .replace(/\\\\/g, '')
      .replace(/\\([#$%&_{}])/g, '$1')
      .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, ' ')
      .replace(/[{}]/g, '')
      .trim();

    for (const wrapped of wrapText(stripped, 86)) {
      lines.push({ text: wrapped, fontSize: fontSizePt });
    }
  }

  if (lines.length === 0) {
    lines.push({ text: 'ResumeForge Custom LaTeX Preview', fontSize: fontSizePt });
  }
  return lines;
}

function buildMultiPagePdfBytes(
  pdfLines: readonly PdfLine[],
  pageSize: 'A4' | 'Letter',
  marginMm: number,
  useSerif: boolean,
): Uint8Array {
  const pageWidth = pageSize === 'A4' ? 595 : 612;
  const pageHeight = pageSize === 'A4' ? 842 : 792;
  const marginPt = Math.round(Math.max(34, Math.min(72, marginMm * 2.835)));

  const pages: string[][] = [];
  let currentOps: string[] = [];
  let cursorY = pageHeight - marginPt;

  const flushPage = () => {
    if (currentOps.length > 0) {
      pages.push(currentOps);
      currentOps = [];
    }
    cursorY = pageHeight - marginPt;
  };

  for (const line of pdfLines) {
    const lineHeight = Math.round(line.fontSize * 1.38);
    const spaceBefore = line.spaceBefore ?? 0;
    if (cursorY - spaceBefore - lineHeight < marginPt && currentOps.length > 0) {
      flushPage();
    } else {
      cursorY -= spaceBefore;
    }
    cursorY -= lineHeight;
    const fontKey = line.bold ? '/F2' : '/F1';
    currentOps.push(
      `BT ${fontKey} ${line.fontSize} Tf 1 0 0 1 ${marginPt} ${cursorY} Tm (${escapePdfString(line.text)}) Tj ET`,
    );
  }
  flushPage();
  if (pages.length === 0) {
    pages.push([
      `BT /F1 11 Tf 1 0 0 1 ${marginPt} ${pageHeight - marginPt - 14} Tm (ResumeForge) Tj ET`,
    ]);
  }

  const regularFont = useSerif ? 'Times-Roman' : 'Helvetica';
  const boldFont = useSerif ? 'Times-Bold' : 'Helvetica-Bold';

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Regular Font, 4: Bold Font
  const pageObjectIds: number[] = [];
  const baseObjId = 5;
  for (let i = 0; i < pages.length; i += 1) {
    pageObjectIds.push(baseObjId + i * 2);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );
  objects.push(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /${regularFont} >>\nendobj\n`);
  objects.push(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /${boldFont} >>\nendobj\n`);

  pages.forEach((ops, index) => {
    const pageObjId = baseObjId + index * 2;
    const contentObjId = pageObjId + 1;
    const stream = `${ops.join('\n')}\n`;
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Contents ${contentObjId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`,
    );
  });

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(body.length);
    body += obj;
  }

  const xrefOffset = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(body);
}

/**
 * Deterministic, browser-local PDF compiler for live preview and export when
 * external WASM TeX binaries are not staged. Validates LaTeX syntax & sandbox
 * rules and emits a real, selectable-text PDF 1.4 document with zero network calls.
 */
export async function compileResumeToLocalPdf(
  input: LocalCompileInput,
  signal?: AbortSignal,
): Promise<LocalCompileOutcome> {
  if (signal?.aborted) {
    return {
      ok: false,
      cancelled: true,
      errorMessage: 'Compilation was cancelled.',
      diagnostics: [],
    };
  }

  const diagnostics = validateLatexSource(input.source);
  if (diagnostics.length > 0) {
    return {
      ok: false,
      errorMessage: `LaTeX validation failed with ${diagnostics.length} error(s).`,
      diagnostics,
    };
  }

  await new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });

  if (signal?.aborted) {
    return {
      ok: false,
      cancelled: true,
      errorMessage: 'Compilation was cancelled.',
      diagnostics: [],
    };
  }

  const pdfLines =
    input.mode === 'custom'
      ? buildCustomLatexPdfLines(input.source, input.document.layout.fontSizePt)
      : buildStructuredPdfLines(input.document);

  const useSerif = input.document.layout.templateId !== 'modern';
  const pdf = buildMultiPagePdfBytes(
    pdfLines,
    input.document.layout.pageSize,
    input.document.layout.marginMm,
    useSerif,
  );

  const artifact: CompiledPreviewArtifact = {
    ...input.target,
    jobId: `local-pdf-${input.target.resumeId}-r${input.target.revision}-${Date.now()}`,
    pdf,
    log: `Local deterministic PDF compiled (${pdf.byteLength} bytes, mode=${input.mode}).`,
    compiledAt: nowUtcTimestamp(),
  };

  return { ok: true, artifact };
}
