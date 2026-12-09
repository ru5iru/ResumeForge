import { isSafeContactUrl, isSafeHttpUrl } from '../core';
import { escapeLatexInline } from './escapeLatex';

// Reject raw TeX grouping braces, backslashes, whitespace, and control characters
const UNSAFE_RAW_URL_CHARS = /[\p{Cc}\s\\{}]/u;

export interface SafeHyperlinkOptions {
  readonly allowMailto?: boolean;
}

export type SafeUrlResult =
  | { readonly ok: true; readonly normalizedUrl: string; readonly encodedUrl: string }
  | { readonly ok: false; readonly reason: string };

export type HyperlinkRenderResult =
  | { readonly ok: true; readonly latex: string }
  | { readonly ok: false; readonly reason: string; readonly fallbackText: string };

/**
 * Separate URL validation and LaTeX-safe `\href` URL encoding path.
 * Approves only https/http (and optional mailto), rejects raw braces, backslashes,
 * whitespace, and control characters, and escapes `%` and `#` for macro-safe `\href`.
 */
export function encodeSafeLatexUrl(
  rawUrl: string,
  options: SafeHyperlinkOptions = {},
): SafeUrlResult {
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: 'URL is empty' };
  }

  if (UNSAFE_RAW_URL_CHARS.test(trimmed)) {
    return {
      ok: false,
      reason: 'URL contains unsafe braces, backslashes, whitespace, or control characters',
    };
  }

  const allowMailto = options.allowMailto ?? true;
  const schemeAllowed = allowMailto ? isSafeContactUrl(trimmed) : isSafeHttpUrl(trimmed);
  if (!schemeAllowed) {
    return {
      ok: false,
      reason: allowMailto
        ? 'URL must use an approved https, http, or mailto scheme'
        : 'URL must use an approved https or http scheme',
    };
  }

  // Re-check canonicalized URL does not contain TeX braces or backslashes
  const parsed = new URL(trimmed);
  const normalizedUrl = parsed.href;
  if (UNSAFE_RAW_URL_CHARS.test(normalizedUrl)) {
    return { ok: false, reason: 'Normalized URL contains unsafe TeX characters' };
  }

  // Escape `%` (TeX comment) and `#` (TeX macro parameter) in a single pass for `\href`
  const encodedUrl = normalizedUrl.replace(/[%#]/g, (ch) => `\\${ch}`);
  return { ok: true, normalizedUrl, encodedUrl };
}

/**
 * Renders a safe `\href{<encodedUrl>}{<escapedLabel>}` command.
 * Rejects unapproved schemes and unsafe TeX sequences, returning escaped plain-text fallback.
 */
export function renderSafeHyperlink(
  rawUrl: string,
  label?: string,
  options: SafeHyperlinkOptions = {},
): HyperlinkRenderResult {
  const urlResult = encodeSafeLatexUrl(rawUrl, options);
  const effectiveLabel = label && label.trim().length > 0 ? label.trim() : rawUrl.trim();
  const escapedLabel = escapeLatexInline(effectiveLabel);

  if (!urlResult.ok) {
    return {
      ok: false,
      reason: urlResult.reason,
      fallbackText: escapedLabel,
    };
  }

  return {
    ok: true,
    latex: `\\href{${urlResult.encodedUrl}}{${escapedLabel}}`,
  };
}
