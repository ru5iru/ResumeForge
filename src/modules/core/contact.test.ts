import { describe, expect, it } from 'vitest';
import {
  contactEmailSchema,
  contactSchema,
  createEmptyContact,
  createId,
  safeContactUrlSchema,
} from './index';

describe('core contact schema', () => {
  it('supports optional fields and blank draft contacts', () => {
    const empty = createEmptyContact();
    expect(contactSchema.parse(empty)).toEqual({ fullName: '', links: [] });

    const minimal = contactSchema.parse({ fullName: 'Alex Example' });
    expect(minimal).toEqual({ fullName: 'Alex Example', links: [] });
    expect(minimal.email).toBeUndefined();
    expect(minimal.phone).toBeUndefined();
    expect(minimal.location).toBeUndefined();
  });

  it('preserves Unicode names, locations, emails, and links without alteration', () => {
    const githubId = createId();
    const portfolioId = createId();
    const mailtoId = createId();

    const parsed = contactSchema.parse({
      fullName: 'Zoë Núñez-Öztürk',
      email: 'josé@münchen.example',
      phone: '+41 44 555 01 99',
      location: 'Zürich, Schweiz · São Paulo',
      links: [
        { id: githubId, label: 'GitHub', url: 'https://github.com/example-user' },
        { id: portfolioId, label: 'Portfólio', url: 'https://münchen.example/résumé' },
        { id: mailtoId, label: 'Email', url: 'mailto:josé@münchen.example' },
      ],
    });

    expect(parsed.fullName).toBe('Zoë Núñez-Öztürk');
    expect(parsed.email).toBe('josé@münchen.example');
    expect(parsed.location).toBe('Zürich, Schweiz · São Paulo');
    expect(parsed.links[1]?.label).toBe('Portfólio');
    expect(parsed.links[1]?.url).toBe('https://münchen.example/résumé');
  });

  it('flags invalid email addresses', () => {
    for (const invalidEmail of [
      '',
      'not-an-email',
      'user@localhost',
      'user @example.com',
      '.user@example.com',
      'user.@example.com',
      'user..name@example.com',
      'user@example..com',
      '@example.com',
      'user@example.com\nBcc:evil@example.com',
    ]) {
      expect(
        contactEmailSchema.safeParse(invalidEmail).success,
        `expected email "${invalidEmail}" to be rejected`,
      ).toBe(false);
    }
  });

  it('flags unsafe or malformed link URLs including javascript, data, and file schemes', () => {
    for (const unsafeUrl of [
      '',
      'example.com',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
      'ftp://example.com/resume.pdf',
      'https://',
      'mailto:',
      'mailto:not-an-email',
      ' https://example.com',
      'https://example.com\nfoo',
    ]) {
      expect(
        safeContactUrlSchema.safeParse(unsafeUrl).success,
        `expected URL "${unsafeUrl}" to be rejected`,
      ).toBe(false);
    }
  });

  it('rejects duplicate link IDs and unknown properties', () => {
    const duplicateId = createId();
    const dupResult = contactSchema.safeParse({
      fullName: 'Alex Example',
      links: [
        { id: duplicateId, label: 'GitHub', url: 'https://github.com/a' },
        { id: duplicateId, label: 'LinkedIn', url: 'https://linkedin.com/in/a' },
      ],
    });
    expect(dupResult.success).toBe(false);

    const extraFieldResult = contactSchema.safeParse({
      fullName: 'Alex Example',
      links: [],
      ssn: '000-00-0000',
    });
    expect(extraFieldResult.success).toBe(false);
  });
});
