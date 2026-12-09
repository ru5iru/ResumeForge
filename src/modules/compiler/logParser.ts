export const MAX_PARSED_LOG_CHARS = 64 * 1024;
export const MAX_PARSED_DIAGNOSTICS = 100;

export type CompilerDiagnosticSeverity = 'error' | 'warning' | 'info';

export interface CompilerDiagnostic {
  readonly id: string;
  readonly severity: CompilerDiagnosticSeverity;
  readonly line: number | null;
  readonly message: string;
  readonly hint?: string | undefined;
  readonly rawExcerpt: string;
}

export interface ParsedCompilerLog {
  readonly boundedLog: string;
  readonly truncated: boolean;
  readonly diagnostics: readonly CompilerDiagnostic[];
  readonly errorCount: number;
  readonly warningCount: number;
}

const DISALLOWED_CONTROL_CHARS = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g; // eslint-disable-line no-control-regex
const FILE_LINE_ERROR_PATTERN = /^[^\s:][^:]*\.tex:(\d+):\s*(.+)$/;
const TEX_LINE_MARKER_PATTERN = /^l\.(\d+)\s*(.*)$/;
const LATEX_WARNING_PATTERN = /^(?:LaTeX|Package\s+[^\s]+)\s+Warning:\s*(.+)$/;
const WARNING_LINE_PATTERN = /on input line (\d+)/;
const OVERFULL_LINE_PATTERN =
  /^Overfull \\(hbox|vbox) \(([0-9]+(?:\.[0-9]+)?)pt too (?:wide|high)\)[^\n]*?(?:at lines? (\d+)|$)/;

function getActionableHint(message: string): string | undefined {
  const lower = message.toLowerCase();
  if (lower.includes('undefined control sequence')) {
    return 'Check for a misspelled LaTeX command or escape literal backslashes as \\textbackslash{}.';
  }
  if (lower.includes('missing $ inserted')) {
    return 'Escape literal _, ^, or $ characters in plain text (\\_, \\textasciicircum{}, \\$).';
  }
  if (lower.includes('file') && lower.includes('not found')) {
    return 'Only packages included in the local offline texlive-basic bundle are available.';
  }
  if (lower.includes('environment') && lower.includes('undefined')) {
    return 'Verify matching \\begin{...} and \\end{...} environment names.';
  }
  if (lower.includes('missing \\item')) {
    return 'Ensure every \\begin{itemize} or \\begin{enumerate} block contains at least one \\item.';
  }
  if (lower.includes('runaway argument') || lower.includes('missing } inserted')) {
    return 'Check for an unclosed { brace or mismatched group delimiter.';
  }
  return undefined;
}

/**
 * Pure, local-only `pdflatex` log parser.
 * Bounds log size, extracts line-mapped errors and warnings with actionable hints,
 * and never transmits logs or analytics externally.
 */
export function parseCompilerLog(
  rawLog: string,
  maxChars = MAX_PARSED_LOG_CHARS,
): ParsedCompilerLog {
  const normalized = rawLog.replace(/\r\n?/g, '\n').replace(DISALLOWED_CONTROL_CHARS, '');
  const truncated = normalized.length > maxChars;
  const boundedLog = truncated ? `${normalized.slice(0, maxChars)}\n[log truncated]` : normalized;
  const lines = boundedLog.split('\n');

  const diagnostics: CompilerDiagnostic[] = [];

  for (let i = 0; i < lines.length && diagnostics.length < MAX_PARSED_DIAGNOSTICS; i += 1) {
    const lineText = lines[i]!.trim();
    if (lineText.length === 0) {
      continue;
    }

    // 1. Classic TeX "! Error message" followed by "l.<N> context"
    if (lineText.startsWith('! ')) {
      const message = lineText.slice(2).trim();
      let mappedLine: number | null = null;
      let contextExcerpt = lineText;

      for (let lookahead = i + 1; lookahead < Math.min(i + 8, lines.length); lookahead += 1) {
        const candidate = lines[lookahead]!.trim();
        const lineMatch = TEX_LINE_MARKER_PATTERN.exec(candidate);
        if (lineMatch && lineMatch[1]) {
          mappedLine = Number(lineMatch[1]);
          contextExcerpt = `${lineText}\n${candidate}`;
          break;
        }
        if (candidate.startsWith('! ')) {
          break;
        }
      }

      const hint = getActionableHint(message);
      diagnostics.push({
        id: `diag-err-${diagnostics.length + 1}`,
        severity: 'error',
        line: mappedLine,
        message,
        ...(hint ? { hint } : {}),
        rawExcerpt: contextExcerpt,
      });
      continue;
    }

    // 2. file:line:error format (e.g. main.tex:14: Undefined control sequence.)
    const fileLineMatch = FILE_LINE_ERROR_PATTERN.exec(lineText);
    if (fileLineMatch && fileLineMatch[1] && fileLineMatch[2]) {
      const message = fileLineMatch[2].trim();
      const hint = getActionableHint(message);
      diagnostics.push({
        id: `diag-err-${diagnostics.length + 1}`,
        severity: 'error',
        line: Number(fileLineMatch[1]),
        message,
        ...(hint ? { hint } : {}),
        rawExcerpt: lineText,
      });
      continue;
    }

    // 3. LaTeX / Package Warning
    const warningMatch = LATEX_WARNING_PATTERN.exec(lineText);
    if (warningMatch && warningMatch[1]) {
      const lineNumMatch = WARNING_LINE_PATTERN.exec(lineText);
      diagnostics.push({
        id: `diag-warn-${diagnostics.length + 1}`,
        severity: 'warning',
        line: lineNumMatch && lineNumMatch[1] ? Number(lineNumMatch[1]) : null,
        message: warningMatch[1].trim(),
        rawExcerpt: lineText,
      });
      continue;
    }

    // 4. Overfull \hbox / \vbox warning
    const overfullMatch = OVERFULL_LINE_PATTERN.exec(lineText);
    if (overfullMatch) {
      diagnostics.push({
        id: `diag-warn-${diagnostics.length + 1}`,
        severity: 'warning',
        line: overfullMatch[3] ? Number(overfullMatch[3]) : null,
        message: `Overfull \\${overfullMatch[1]} (${overfullMatch[2]}pt)`,
        hint: 'Consider shortening long unbroken text or wrapping long URLs.',
        rawExcerpt: lineText,
      });
    }
  }

  let errorCount = 0;
  let warningCount = 0;
  for (const diag of diagnostics) {
    if (diag.severity === 'error') errorCount += 1;
    if (diag.severity === 'warning') warningCount += 1;
  }

  return {
    boundedLog,
    truncated,
    diagnostics,
    errorCount,
    warningCount,
  };
}
