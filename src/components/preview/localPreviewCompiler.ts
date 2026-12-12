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
  readonly align?: 'left' | 'center';
  readonly accent?: boolean;
  readonly ruleAfter?: boolean;
  readonly keepWithNext?: boolean;
}

interface PdfTemplateStyle {
  readonly useSerif: boolean;
  readonly centerHeader: boolean;
  readonly uppercaseHeadings: boolean;
  readonly accentRgb: readonly [number, number, number] | null;
}

function getTemplatePdfStyle(templateId: ResumeDocument['layout']['templateId']): PdfTemplateStyle {
  switch (templateId) {
    case 'modern':
      return {
        useSerif: false,
        centerHeader: false,
        uppercaseHeadings: false,
        accentRgb: [0.11, 0.27, 0.46],
      };
    case 'professional':
      return {
        useSerif: true,
        centerHeader: false,
        uppercaseHeadings: true,
        accentRgb: [0.18, 0.22, 0.28],
      };
    case 'academic':
      return {
        useSerif: true,
        centerHeader: true,
        uppercaseHeadings: false,
        accentRgb: null,
      };
    case 'classic':
    default:
      return {
        useSerif: true,
        centerHeader: true,
        uppercaseHeadings: false,
        accentRgb: null,
      };
  }
}

function formatLinkDisplay(label: string, url: string): string {
  const cleanUrl = url.trim();
  const cleanLabel = label.trim();
  if (!cleanLabel || /^link\s+\d+$/i.test(cleanLabel)) {
    return cleanUrl;
  }
  return `${cleanLabel}: ${cleanUrl}`;
}

export interface UnencodablePdfCharacter {
  readonly char: string;
  readonly codePoint: string;
}

const MAPPED_PDF_PUNCTUATION = new Set([
  '\u2013',
  '\u2014',
  '\u2018',
  '\u2019',
  '\u201C',
  '\u201D',
  '\u2022',
  '\u00B7',
]);

function isEncodablePdfCharacter(char: string): boolean {
  const code = char.codePointAt(0);
  if (code === undefined) return true;
  if (code === 0x09 || code === 0x0a || code === 0x0d) return true;
  if (code >= 0x20 && code <= 0x7e) return true;
  return MAPPED_PDF_PUNCTUATION.has(char);
}

function formatCodePoint(char: string): string {
  const code = char.codePointAt(0) ?? 0;
  return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
}

function collectStructuredResumeTexts(doc: ResumeDocument): string[] {
  const texts: string[] = [];
  const push = (value?: string | null) => {
    if (value && value.trim().length > 0) {
      texts.push(value);
    }
  };

  push(doc.contact.fullName.trim() || doc.title.trim());
  push(doc.contact.email);
  push(doc.contact.phone);
  push(doc.contact.location);
  for (const link of doc.contact.links) {
    push(link.label);
    push(link.url);
  }

  const orderedOutline = buildOrderedSourceOutline(doc);
  for (const item of orderedOutline) {
    switch (item.key) {
      case 'summary':
        push(doc.summary);
        break;
      case 'experience':
        for (const exp of doc.experience) {
          push(exp.role);
          push(exp.company);
          push(exp.location);
          for (const bullet of exp.bullets) {
            push(bullet.text);
          }
        }
        break;
      case 'education':
        for (const edu of doc.education) {
          push(edu.qualification);
          push(edu.field);
          push(edu.institution);
          push(edu.grade);
        }
        break;
      case 'skills':
        for (const group of doc.skills) {
          push(group.label);
          for (const skill of group.items) {
            push(skill.text);
          }
        }
        break;
      case 'projects':
        for (const project of doc.projects) {
          push(project.title);
          push(project.description);
          for (const tech of project.technologies) {
            push(tech.text);
          }
          for (const bullet of project.bullets) {
            push(bullet.text);
          }
          for (const link of project.links) {
            push(link.label);
            push(link.url);
          }
        }
        break;
      case 'certifications':
        for (const cert of doc.certifications) {
          push(cert.name);
          push(cert.issuer);
          push(cert.url);
        }
        break;
      case 'achievements':
        for (const entry of doc.achievements) {
          push(entry.text);
        }
        break;
      case 'languages':
        for (const entry of doc.languages) {
          push(entry.text);
        }
        break;
      case 'publications':
        for (const entry of doc.publications) {
          push(entry.text);
        }
        break;
      default: {
        if (item.key.startsWith('custom:')) {
          const customId = item.key.slice('custom:'.length);
          const customSection = doc.customSections.find((section) => section.id === customId);
          if (customSection) {
            push(customSection.heading);
            for (const entry of customSection.entries) {
              push(entry.text);
            }
          }
        }
        break;
      }
    }
  }

  return texts;
}

/**
 * Interim RF-188 guard: scans raw resume text (or custom LaTeX source) before
 * ASCII sanitization and returns any distinct characters that the current local
 * PDF generator cannot encode without silent loss (removed when RF-199 wires in BusyTeX).
 */
export function detectUnencodablePdfCharacters(input: {
  readonly document: ResumeDocument;
  readonly source: string;
  readonly mode: SourceMode;
}): readonly UnencodablePdfCharacter[] {
  const texts =
    input.mode === 'custom' ? [input.source] : collectStructuredResumeTexts(input.document);

  const seen = new Set<string>();
  const unsupported: UnencodablePdfCharacter[] = [];

  for (const text of texts) {
    for (const char of Array.from(text)) {
      if (isEncodablePdfCharacter(char) || seen.has(char)) {
        continue;
      }
      seen.add(char);
      unsupported.push({
        char,
        codePoint: formatCodePoint(char),
      });
    }
  }

  return unsupported;
}

export function formatUnencodablePdfCharactersMessage(
  characters: readonly UnencodablePdfCharacter[],
): string {
  const MAX_LISTED = 12;
  const listed = characters
    .slice(0, MAX_LISTED)
    .map((entry) => `${entry.char} (${entry.codePoint})`)
    .join(', ');
  const overflow =
    characters.length > MAX_LISTED ? `, and ${characters.length - MAX_LISTED} more` : '';
  return `PDF export is blocked because the current local PDF generator cannot encode these characters without dropping them: ${listed}${overflow}. Replace them or export .tex instead.`;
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

function buildStructuredPdfLines(doc: ResumeDocument, style: PdfTemplateStyle): PdfLine[] {
  const lines: PdfLine[] = [];
  const bodySize = Math.max(9, Math.min(12, doc.layout.fontSizePt));
  const headingSize = bodySize + 1.5;
  const maxChars = Math.max(60, Math.floor(92 - (doc.layout.marginMm - 15) * 1.4));
  const headerAlign: 'left' | 'center' = style.centerHeader ? 'center' : 'left';

  const pushSectionHeading = (heading: string) => {
    lines.push({
      text: style.uppercaseHeadings ? heading.toUpperCase() : heading,
      fontSize: headingSize,
      bold: true,
      spaceBefore: 11,
      accent: style.accentRgb !== null,
      ruleAfter: true,
      keepWithNext: true,
    });
  };

  const name = doc.contact.fullName.trim() || doc.title.trim() || 'Untitled Resume';
  lines.push({
    text: name,
    fontSize: doc.layout.templateId === 'academic' ? 17 : 16,
    bold: true,
    align: headerAlign,
    accent: style.accentRgb !== null,
  });

  const contactParts = [
    doc.contact.email,
    doc.contact.phone,
    doc.contact.location,
    ...doc.contact.links.map((l) => formatLinkDisplay(l.label, l.url)),
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));

  if (contactParts.length > 0) {
    for (const wrapped of wrapText(contactParts.join(' | '), maxChars)) {
      lines.push({ text: wrapped, fontSize: bodySize - 0.5, align: headerAlign });
    }
  }

  const orderedOutline = buildOrderedSourceOutline(doc);

  for (const item of orderedOutline) {
    if (item.key === 'summary' && doc.summary && doc.summary.trim().length > 0) {
      const sectionLines: PdfLine[] = [];
      for (const paragraph of doc.summary.split(/\r?\n/)) {
        for (const wrapped of wrapText(paragraph, maxChars)) {
          sectionLines.push({ text: wrapped, fontSize: bodySize });
        }
      }
      if (sectionLines.length > 0) {
        pushSectionHeading(item.heading);
        lines.push(...sectionLines);
      }
    } else if (item.key === 'experience' && doc.experience.length > 0) {
      const sectionLines: PdfLine[] = [];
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
            sectionLines.push({
              text: wrapped,
              fontSize: bodySize,
              bold: true,
              spaceBefore: 5,
              keepWithNext: true,
            });
          }
        }
        for (const bullet of exp.bullets) {
          const wrapped = wrapText(bullet.text, maxChars - 3);
          wrapped.forEach((line, idx) => {
            sectionLines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
          });
        }
      }
      if (sectionLines.length > 0) {
        pushSectionHeading(item.heading);
        lines.push(...sectionLines);
      }
    } else if (item.key === 'education' && doc.education.length > 0) {
      const sectionLines: PdfLine[] = [];
      for (const edu of doc.education) {
        const dates = [formatPartialDate(edu.start), formatPartialDate(edu.end)]
          .filter(Boolean)
          .join(' - ');
        const row = [edu.institution, edu.qualification, edu.field, edu.grade, dates]
          .filter(Boolean)
          .join(' | ');
        for (const wrapped of wrapText(row, maxChars)) {
          sectionLines.push({ text: wrapped, fontSize: bodySize, spaceBefore: 3 });
        }
      }
      if (sectionLines.length > 0) {
        pushSectionHeading(item.heading);
        lines.push(...sectionLines);
      }
    } else if (item.key === 'skills' && doc.skills.length > 0) {
      const sectionLines: PdfLine[] = [];
      for (const cat of doc.skills) {
        const list = cat.items
          .map((i) => i.text)
          .filter(Boolean)
          .join(', ');
        const row = cat.label ? `${cat.label}: ${list}` : list;
        for (const wrapped of wrapText(row, maxChars)) {
          sectionLines.push({ text: wrapped, fontSize: bodySize });
        }
      }
      if (sectionLines.length > 0) {
        pushSectionHeading(item.heading);
        lines.push(...sectionLines);
      }
    } else if (item.key === 'projects' && doc.projects.length > 0) {
      const sectionLines: PdfLine[] = [];
      for (const proj of doc.projects) {
        const header = [proj.title, proj.description].filter(Boolean).join(' - ');
        if (header) {
          for (const wrapped of wrapText(header, maxChars)) {
            sectionLines.push({
              text: wrapped,
              fontSize: bodySize,
              bold: true,
              spaceBefore: 5,
              keepWithNext: true,
            });
          }
        }
        if (proj.links.length > 0) {
          const linksLine = proj.links
            .map((l) => formatLinkDisplay(l.label, l.url))
            .filter(Boolean)
            .join(' | ');
          for (const wrapped of wrapText(linksLine, maxChars)) {
            sectionLines.push({ text: wrapped, fontSize: bodySize - 0.5 });
          }
        }
        if (proj.technologies.length > 0) {
          const techLine = `Technologies: ${proj.technologies.map((t) => t.text).join(', ')}`;
          for (const wrapped of wrapText(techLine, maxChars)) {
            sectionLines.push({ text: wrapped, fontSize: bodySize - 0.5 });
          }
        }
        for (const bullet of proj.bullets) {
          const wrapped = wrapText(bullet.text, maxChars - 3);
          wrapped.forEach((line, idx) => {
            sectionLines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
          });
        }
      }
      if (sectionLines.length > 0) {
        pushSectionHeading(item.heading);
        lines.push(...sectionLines);
      }
    } else if (item.key === 'certifications' && doc.certifications.length > 0) {
      const sectionLines: PdfLine[] = [];
      for (const cert of doc.certifications) {
        const issuedStr = formatPartialDate(cert.issued);
        const expiresStr = formatPartialDate(cert.expires);
        const datePart = issuedStr
          ? expiresStr
            ? `${issuedStr} (Expires ${expiresStr})`
            : issuedStr
          : expiresStr
            ? `Expires ${expiresStr}`
            : '';
        const row = [cert.name, cert.issuer, datePart, cert.url].filter(Boolean).join(' | ');
        for (const wrapped of wrapText(row, maxChars)) {
          sectionLines.push({ text: wrapped, fontSize: bodySize, spaceBefore: 2 });
        }
      }
      if (sectionLines.length > 0) {
        pushSectionHeading(item.heading);
        lines.push(...sectionLines);
      }
    } else if (
      (item.key === 'achievements' || item.key === 'languages' || item.key === 'publications') &&
      doc[item.key].length > 0
    ) {
      const sectionLines: PdfLine[] = [];
      for (const entry of doc[item.key]) {
        const wrapped = wrapText(entry.text, maxChars - 3);
        wrapped.forEach((line, idx) => {
          sectionLines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
        });
      }
      if (sectionLines.length > 0) {
        pushSectionHeading(item.heading);
        lines.push(...sectionLines);
      }
    } else if (item.key.startsWith('custom:')) {
      const customId = item.key.slice('custom:'.length);
      const customSection = doc.customSections.find((s) => s.id === customId);
      if (customSection && customSection.entries.length > 0) {
        const sectionLines: PdfLine[] = [];
        for (const entry of customSection.entries) {
          const wrapped = wrapText(entry.text, maxChars - 3);
          wrapped.forEach((line, idx) => {
            sectionLines.push({ text: idx === 0 ? `- ${line}` : `  ${line}`, fontSize: bodySize });
          });
        }
        if (sectionLines.length > 0) {
          pushSectionHeading(customSection.heading || item.heading);
          lines.push(...sectionLines);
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

function estimateTextWidthPt(text: string, fontSize: number, bold: boolean): number {
  const factor = bold ? 0.54 : 0.49;
  return text.length * fontSize * factor;
}

function buildMultiPagePdfBytes(
  pdfLines: readonly PdfLine[],
  pageSize: 'A4' | 'Letter',
  marginMm: number,
  style: PdfTemplateStyle,
): Uint8Array {
  const pageWidth = pageSize === 'A4' ? 595 : 612;
  const pageHeight = pageSize === 'A4' ? 842 : 792;
  const marginPt = Math.round(Math.max(34, Math.min(72, marginMm * 2.835)));
  const contentWidth = pageWidth - marginPt * 2;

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

  for (let i = 0; i < pdfLines.length; i += 1) {
    const line = pdfLines[i];
    if (!line) continue;
    const lineHeight = Math.round(line.fontSize * 1.38);
    const spaceBefore = currentOps.length === 0 ? 0 : (line.spaceBefore ?? 0);
    const ruleExtra = line.ruleAfter ? 6 : 0;

    // Prevent orphaned section or entry headings at the bottom of a page
    let minFollowingHeight = 0;
    if (line.keepWithNext) {
      const nextLine = pdfLines[i + 1];
      if (nextLine) {
        minFollowingHeight = (nextLine.spaceBefore ?? 0) + Math.round(nextLine.fontSize * 1.38) + 8;
      }
    }

    if (
      cursorY - spaceBefore - lineHeight - ruleExtra - minFollowingHeight < marginPt &&
      currentOps.length > 0
    ) {
      flushPage();
    } else {
      cursorY -= spaceBefore;
    }

    cursorY -= lineHeight;
    const fontKey = line.bold ? '/F2' : '/F1';
    let x = marginPt;
    if (line.align === 'center') {
      const approxWidth = estimateTextWidthPt(line.text, line.fontSize, Boolean(line.bold));
      x = Math.max(marginPt, Math.round(marginPt + (contentWidth - approxWidth) / 2));
    }

    const rgb = line.accent && style.accentRgb ? style.accentRgb : null;
    const colorPrefix = rgb
      ? `${rgb[0].toFixed(2)} ${rgb[1].toFixed(2)} ${rgb[2].toFixed(2)} rg `
      : '0 0 0 rg ';
    currentOps.push(
      `${colorPrefix}BT ${fontKey} ${line.fontSize} Tf 1 0 0 1 ${x} ${cursorY} Tm (${escapePdfString(line.text)}) Tj ET`,
    );

    if (line.ruleAfter) {
      const ruleY = cursorY - 3;
      const strokeColor = rgb
        ? `${rgb[0].toFixed(2)} ${rgb[1].toFixed(2)} ${rgb[2].toFixed(2)} RG`
        : '0.72 0.72 0.72 RG';
      currentOps.push(
        `q ${strokeColor} 0.6 w ${marginPt} ${ruleY} m ${pageWidth - marginPt} ${ruleY} l S Q`,
      );
      cursorY -= 5;
    }
  }
  flushPage();
  if (pages.length === 0) {
    pages.push([
      `0 0 0 rg BT /F1 11 Tf 1 0 0 1 ${marginPt} ${pageHeight - marginPt - 14} Tm (ResumeForge) Tj ET`,
    ]);
  }

  const regularFont = style.useSerif ? 'Times-Roman' : 'Helvetica';
  const boldFont = style.useSerif ? 'Times-Bold' : 'Helvetica-Bold';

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

  const style = getTemplatePdfStyle(input.document.layout.templateId);
  const unencodable = detectUnencodablePdfCharacters(input);
  if (unencodable.length > 0) {
    const message = formatUnencodablePdfCharactersMessage(unencodable);
    return {
      ok: false,
      errorMessage: message,
      diagnostics: [
        {
          id: 'local-unencodable-characters',
          severity: 'error',
          line: null,
          message,
          rawExcerpt: unencodable.map((entry) => entry.char).join(' '),
        },
      ],
    };
  }

  const pdfLines =
    input.mode === 'custom'
      ? buildCustomLatexPdfLines(input.source, input.document.layout.fontSizePt)
      : buildStructuredPdfLines(input.document, style);

  const pdf = buildMultiPagePdfBytes(
    pdfLines,
    input.document.layout.pageSize,
    input.document.layout.marginMm,
    style,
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
