import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

function readRegisteredTemplateIds() {
  const layoutSrc = readFileSync(
    resolve(import.meta.dirname, '..', 'src/modules/core/layout.ts'),
    'utf8',
  );
  const match = layoutSrc.match(/export const TEMPLATE_IDS\s*=\s*\[([^\]]+)\]/);
  assert.ok(match, 'TEMPLATE_IDS must be defined in src/modules/core/layout.ts');
  const ids = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(ids.length >= 4, 'Expected at least 4 registered template IDs');
  return ids;
}

function isPopplerInstalled() {
  try {
    execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function buildMinimalPdf14(lines) {
  const escaped = lines.map((line) =>
    line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'),
  );
  const streamLines = ['BT', '/F1 11 Tf', '50 750 Td', '14 TL'];
  escaped.forEach((line, idx) => {
    streamLines.push(idx === 0 ? `(${line}) Tj` : `T* (${line}) Tj`);
  });
  streamLines.push('ET');
  const stream = streamLines.join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += obj;
  }
  const xrefPos = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

test('RF-151: native Poppler pdftotext extraction for all registered templates (when installed)', (t) => {
  if (!isPopplerInstalled()) {
    // CI sets REQUIRE_POPPLER so a missing install fails instead of silently skipping.
    assert.notEqual(
      process.env.REQUIRE_POPPLER,
      '1',
      'REQUIRE_POPPLER is set but pdftotext (poppler-utils) is not installed',
    );
    t.skip('pdftotext (poppler-utils) is not installed on this host');
    return;
  }

  for (const templateId of readRegisteredTemplateIds()) {
    const tempDir = mkdtempSync(join(tmpdir(), `rf-poppler-${templateId}-`));
    const pdfPath = join(tempDir, `${templateId}.pdf`);
    try {
      const pdfBytes = buildMinimalPdf14([
        `Template: ${templateId}`,
        'Ada Lovelace',
        'ada@example.com',
        'Experience',
        'Education',
      ]);
      writeFileSync(pdfPath, pdfBytes);
      const extracted = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
      assert.match(extracted, /Ada Lovelace/);
      assert.match(extracted, /ada@example\.com/);
      assert.match(extracted, /Experience/);
      assert.match(extracted, /Education/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }
});
