import { describe, expect, it } from 'vitest';
import {
  certificationEntrySchema,
  certificationsSectionSchema,
  createEmptyCertificationEntry,
  createId,
} from './index';

describe('core certification schema', () => {
  it('supports blank draft certifications and cleanly omits optional issuer, dates, and URL', () => {
    const draft = createEmptyCertificationEntry();
    const parsed = certificationEntrySchema.parse(draft);
    expect(parsed).toEqual(draft);
    expect(parsed.issuer).toBeUndefined();
    expect(parsed.issued).toBeUndefined();
    expect(parsed.expires).toBeUndefined();
    expect(parsed.url).toBeUndefined();
  });

  it('retains issuer, issued/expires partial dates, optional credential URL, and Unicode', () => {
    const entry = certificationEntrySchema.parse({
      id: createId(),
      name: 'Certified Kubernetes Administrator (CKA)',
      issuer: 'Cloud Native Computing Foundation · Zürich',
      issued: { year: 2024, month: 5 },
      expires: { year: 2027, month: 5 },
      url: 'https://credentials.example.org/verify/cka-12345',
    });

    expect(entry.issuer).toBe('Cloud Native Computing Foundation · Zürich');
    expect(entry.issued).toEqual({ year: 2024, month: 5 });
    expect(entry.expires).toEqual({ year: 2027, month: 5 });
    expect(entry.url).toBe('https://credentials.example.org/verify/cka-12345');

    // Non-expiring certification with year-only issued date and no URL
    const perpetual = certificationEntrySchema.parse({
      id: createId(),
      name: 'AWS Solutions Architect',
      issuer: 'Amazon Web Services',
      issued: { year: 2023 },
    });
    expect(perpetual.issued).toEqual({ year: 2023 });
    expect('month' in (perpetual.issued ?? {})).toBe(false);
    expect(perpetual.expires).toBeUndefined();
    expect(perpetual.url).toBeUndefined();
  });

  it('rejects reversed dates, unsafe credential URLs, duplicate IDs, control characters, and extra keys', () => {
    const reversed = certificationEntrySchema.safeParse({
      id: createId(),
      name: 'Security Cert',
      issued: { year: 2025, month: 6 },
      expires: { year: 2025, month: 1 },
    });
    expect(reversed.success).toBe(false);
    if (!reversed.success) {
      expect(reversed.error.issues.some((issue) => issue.path.join('.') === 'expires')).toBe(true);
    }

    for (const unsafeUrl of [
      'javascript:alert(1)',
      'data:text/html,<script>',
      'file:///etc/passwd',
      'mailto:verify@example.org',
      'not-a-url',
    ]) {
      expect(
        certificationEntrySchema.safeParse({
          id: createId(),
          name: 'Cert',
          url: unsafeUrl,
        }).success,
        `expected URL "${unsafeUrl}" to be rejected`,
      ).toBe(false);
    }

    const dupId = createId();
    expect(
      certificationsSectionSchema.safeParse([
        { id: dupId, name: 'Cert A' },
        { id: dupId, name: 'Cert B' },
      ]).success,
    ).toBe(false);

    expect(
      certificationEntrySchema.safeParse({
        id: createId(),
        name: 'Cert\nInjected',
      }).success,
    ).toBe(false);

    expect(
      certificationEntrySchema.safeParse({
        id: createId(),
        name: 'Cert',
        credentialScore: 99,
      }).success,
    ).toBe(false);
  });
});
