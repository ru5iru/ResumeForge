import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyCertificationEntry } from '../../modules/core';
import type { CertificationEntry } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { CertificationsEditor } from './CertificationsEditor';
import {
  certificationEntryToFormRow,
  createEmptyCertificationRow,
  getSafeCertificationHref,
  validateAndNormalizeCertificationRows,
} from './certificationsEditorModel';

describe('CertificationsEditor (RF-076)', () => {
  it('supports credentials with and without optional dates and URLs in IndexedDB', async () => {
    const created = await resumeRepository.create({ title: 'Certifications Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const rowMinimal = {
      ...createEmptyCertificationRow(),
      name: '  AWS Solutions Architect  ',
    };
    const rowFull = {
      ...createEmptyCertificationRow(),
      name: '  Certified Kubernetes Administrator  ',
      issuer: '  CNCF  ',
      issuedYear: '2024',
      issuedMonth: '6',
      expiresYear: '2027',
      expiresMonth: '',
      url: '  https://example.invalid/verify/cka-123  ',
    };

    const validated = validateAndNormalizeCertificationRows([rowMinimal, rowFull]);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      certifications: validated.entries,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    expect(reloaded.value.certifications[0]).toEqual({
      id: rowMinimal.id,
      name: 'AWS Solutions Architect',
    });
    expect(reloaded.value.certifications[1]).toEqual({
      id: rowFull.id,
      name: 'Certified Kubernetes Administrator',
      issuer: 'CNCF',
      issued: { year: 2024, month: 6 },
      expires: { year: 2027 },
      url: 'https://example.invalid/verify/cka-123',
    });
  });

  it('rejects reversed expiration dates and unsafe URLs and keeps invalid URLs inactive', () => {
    const row = certificationEntryToFormRow(createEmptyCertificationEntry());
    const reversed = validateAndNormalizeCertificationRows([
      {
        ...row,
        name: 'Cert A',
        issuedYear: '2025',
        expiresYear: '2023',
      },
    ]);
    expect(reversed.ok).toBe(false);
    if (!reversed.ok) {
      expect(reversed.rowErrors[0]?.expires).toBe('Expiration date cannot precede issued date');
    }

    expect(getSafeCertificationHref('javascript:alert(1)')).toBeNull();
    expect(getSafeCertificationHref('https://example.invalid/cert')).toBe(
      'https://example.invalid/cert',
    );

    const unsafeEntry = {
      ...createEmptyCertificationEntry(),
      name: 'Bad URL Cert',
      url: 'javascript:alert(1)',
    } as CertificationEntry;

    const html = renderToStaticMarkup(
      <CertificationsEditor
        initialEntries={[unsafeEntry]}
        saving={false}
        onSaveCertifications={() => {}}
      />,
    );
    expect(html).not.toContain('href="javascript:alert(1)"');
    expect(html).toContain('data-link-state="inactive"');
  });
});
