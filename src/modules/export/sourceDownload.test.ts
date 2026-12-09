import { describe, expect, it } from 'vitest';
import {
  buildTexDownloadArtifact,
  sanitizeDownloadBaseName,
  triggerBrowserFileDownload,
} from './sourceDownload';

describe('sourceDownload (RF-112)', () => {
  it('encodes exact UTF-8 .tex bytes matching the editor source verbatim', () => {
    const editorSource = [
      '\\documentclass[11pt]{article}',
      '% UTF-8 check: résumé — 東京 — 100\\%',
      '\\begin{document}',
      'Line with trailing spaces   ',
      '\\end{document}',
      '',
    ].join('\n');

    const artifact = buildTexDownloadArtifact(editorSource, 'Senior Engineer — Resume');
    expect(artifact.filename).toBe('Senior-Engineer-—-Resume.tex');
    expect(artifact.mimeType).toBe('application/x-tex;charset=utf-8');
    expect(artifact.byteLength).toBe(artifact.bytes.byteLength);

    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(artifact.bytes);
    expect(decoded).toBe(editorSource);
    expect(artifact.bytes).toEqual(new TextEncoder().encode(editorSource));
  });

  it('sanitizes unsafe filenames including path traversal, control chars, and Windows reserved names', () => {
    expect(sanitizeDownloadBaseName('../../etc/passwd')).toBe('etc-passwd');
    expect(sanitizeDownloadBaseName('a<b>c:d"e/f\\g|h?i*j')).toBe('a-b-c-d-e-f-g-h-i-j');
    expect(sanitizeDownloadBaseName('   ...   ')).toBe('resume');
    expect(sanitizeDownloadBaseName('CON')).toBe('CON-file');
    expect(sanitizeDownloadBaseName('nul')).toBe('nul-file');
    expect(sanitizeDownloadBaseName('a'.repeat(120)).length).toBeLessThanOrEqual(64);
  });

  it('triggers browser download with exact blob bytes and always revokes the object URL', async () => {
    const editorSource = '\\section*{Summary}\nDeterministic export.';
    const artifact = buildTexDownloadArtifact(editorSource, 'Ada Lovelace');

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
    expect(clickedFilename).toBe('Ada-Lovelace.tex');
    expect(revokedUrl).toBe('blob:local-tex-1');
    expect(capturedBlob).not.toBeNull();
    const blobBytes = new Uint8Array(await capturedBlob!.arrayBuffer());
    expect(blobBytes).toEqual(artifact.bytes);
  });
});
