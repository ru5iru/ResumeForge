import { z } from 'zod';
import { entityIdSchema } from './ids';

// Reject ASCII control characters (0x00-0x1F, 0x7F) to prevent header/LaTeX control injection
const CONTROL_CHAR_PATTERN = /[\p{Cc}]/u;

// Unicode-friendly practical email validator (no whitespace, valid local@domain.tld)
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export function isValidContactEmail(value: string): boolean {
  if (value.length === 0 || value.length > 254 || CONTROL_CHAR_PATTERN.test(value)) {
    return false;
  }
  if (!EMAIL_PATTERN.test(value)) {
    return false;
  }
  const parts = value.split('@');
  if (parts.length !== 2) {
    return false;
  }
  const [local, domain] = parts;
  if (!local || !domain) {
    return false;
  }
  if (
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..')
  ) {
    return false;
  }
  return true;
}

export function isSafeContactUrl(value: string): boolean {
  if (value.length === 0 || value.length > 2048 || CONTROL_CHAR_PATTERN.test(value)) {
    return false;
  }
  if (value.trim() !== value) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    return parsed.hostname.length > 0;
  }

  if (parsed.protocol === 'mailto:') {
    return isValidContactEmail(parsed.pathname);
  }

  return false;
}

export const MAX_FULL_NAME_LENGTH = 200;
export const MAX_PHONE_LENGTH = 64;
export const MAX_LOCATION_LENGTH = 200;
export const MAX_LINK_LABEL_LENGTH = 120;

export const contactEmailSchema = z
  .string()
  .refine(isValidContactEmail, 'Email must be a valid address, for example jordan@example.com.');

export const safeContactUrlSchema = z
  .string()
  .refine(
    isSafeContactUrl,
    'Link URL must start with https://, http://, or mailto:, for example https://github.com/yourname.',
  );

export const contactLinkSchema = z
  .object({
    id: entityIdSchema,
    label: z
      .string()
      .max(
        MAX_LINK_LABEL_LENGTH,
        `Link label must be ${MAX_LINK_LABEL_LENGTH} characters or fewer, for example GitHub.`,
      )
      .refine(
        (v) => !CONTROL_CHAR_PATTERN.test(v),
        'Link label cannot contain control characters.',
      ),
    url: safeContactUrlSchema,
  })
  .strict();

export type ContactLink = z.infer<typeof contactLinkSchema>;

export const contactSchema = z
  .object({
    fullName: z
      .string()
      .max(
        MAX_FULL_NAME_LENGTH,
        `Full name must be ${MAX_FULL_NAME_LENGTH} characters or fewer, for example Jordan Taylor.`,
      )
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Full name cannot contain control characters.'),
    email: contactEmailSchema.optional(),
    phone: z
      .string()
      .max(
        MAX_PHONE_LENGTH,
        `Phone must be ${MAX_PHONE_LENGTH} characters or fewer, for example +1 555-0100.`,
      )
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Phone cannot contain control characters.')
      .optional(),
    location: z
      .string()
      .max(
        MAX_LOCATION_LENGTH,
        `Location must be ${MAX_LOCATION_LENGTH} characters or fewer, for example Seattle, WA.`,
      )
      .refine((v) => !CONTROL_CHAR_PATTERN.test(v), 'Location cannot contain control characters.')
      .optional(),
    links: z.array(contactLinkSchema).max(20, 'At most 20 contact links allowed').default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.links.forEach((link, index) => {
      if (seen.has(link.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['links', index, 'id'],
          message: 'Contact link IDs must be unique',
        });
      }
      seen.add(link.id);
    });
  });

export type Contact = z.infer<typeof contactSchema>;

export function createEmptyContact(): Contact {
  return {
    fullName: '',
    links: [],
  };
}
