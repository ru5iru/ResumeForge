import { describe, expect, it } from 'vitest';
import {
  buildDatedDownloadBaseName,
  buildTexDownloadArtifact,
  sanitizeDownloadBaseName,
  triggerBrowserFileDownload,
} from './sourceDownload';

const FIXED_DATE = new Date(2026, 3, 18); // 2026-04-18

describe('sourceDownload (RF-112 / RF-226)', () => {
  it('encodes exact UTF-8 .tex bytes matching the editor source verbatim with an ASCII-safe dated filename', () => {
    const editorSource = [
      '\\documentclass[11pt]{article}',
      '% UTF-8 check: résumé — 東京 — 100\\%',
      '\\begin{document}',
      'Line with trailing spaces   ',
      '\\end{document}',
      '',
    ].join('\n');

    const artifact = buildTexDownloadArtifact(editorSource, 'Senior Engineer — Resume', FIXED_DATE);
    expect(artifact.filename).toBe('Senior-Engineer-Resume-2026-04-18.tex');
    expect(artifact.mimeType).toBe('application/x-tex;charset=utf-8');
    expect(artifact.byteLength).toBe(artifact.bytes.byteLength);

    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(artifact.bytes);
    expect(decoded).toBe(editorSource);
    expect(artifact.bytes).toEqual(new TextEncoder().encode(editorSource));
  });

  it('sanitizes unsafe filenames including accents, quotes, slashes, Sinhala, emoji, control chars, and Windows reserved names', () => {
    expect(sanitizeDownloadBaseName('../../etc/passwd')).toBe('etc-passwd');
    expect(sanitizeDownloadBaseName('a<b>c:d"e/f\\g|h?i*j')).toBe('a-b-c-d-e-f-g-h-i-j');
    expect(sanitizeDownloadBaseName('   ...   ')).toBe('resume');
    expect(sanitizeDownloadBaseName('CON')).toBe('CON-file');
    expect(sanitizeDownloadBaseName('nul')).toBe('nul-file');
    expect(sanitizeDownloadBaseName('a'.repeat(120)).length).toBeLessThanOrEqual(64);

    // RF-226: accents, smart quotes, slashes, Sinhala, emoji
    expect(sanitizeDownloadBaseName('José Müller — "Staff" / CV 🚀')).toBe('Jose-Muller-Staff-CV');
    expect(sanitizeDownloadBaseName("O'Connor’s Résumé (Straße)")).toBe(
      'O-Connor-s-Resume-Strasse',
    );
    expect(sanitizeDownloadBaseName('රැකියා විස්තරය')).toBe('resume');
    expect(sanitizeDownloadBaseName('🚀🔥✨')).toBe('resume');
    expect(buildDatedDownloadBaseName('රැකියා 🚀', FIXED_DATE)).toBe('resume-2026-04-18');
    expect(buildDatedDownloadBaseName('Ada Lovelace 2026-04-18', FIXED_DATE)).toBe(
      'Ada-Lovelace-2026-04-18',
    );
  });

  it('triggers browser download with exact blob bytes and always revokes the object URL', async () => {
    const editorSource = '\\section*{Summary}\nDeterministic export.';
    const artifact = buildTexDownloadArtifact(editorSource, 'Ada Lovelace', FIXED_DATE);

    let capturedBlob: Blob | null = null;
    let clickedHref = '';
    let clickedFilename = '';
    let revokedUrl = '';

    triggerBrowserFileDownload(artifact, {
      createObjectURL: (blob) => {
        capturedBlob = blob;
        return 'blob:local-tex-1';
      },
      clickLink: (href, filename) => {
        clickedHref = href;
        clickedFilename = filename;
      },
      revokeObjectURL: (url) => {
        revokedUrl = url;
      },
    });

    expect(clickedHref).toBe('blob:local-tex-1');
    expect(clickedFilename).toBe('Ada-Lovelace-2026-04-18.tex');
    expect(revokedUrl).toBe('blob:local-tex-1');
    expect(capturedBlob).not.toBeNull();
    const blobBytes = new Uint8Array(await capturedBlob!.arrayBuffer());
    expect(blobBytes).toEqual(artifact.bytes);
  });
});
