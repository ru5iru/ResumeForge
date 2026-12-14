import {
  contactSchema,
  isSafeContactUrl,
  MAX_FULL_NAME_LENGTH,
  MAX_LINK_LABEL_LENGTH,
  MAX_LOCATION_LENGTH,
  MAX_PHONE_LENGTH,
} from '../../modules/core';
import type { Contact } from '../../modules/core';

export interface ContactLinkFormRow {
  id: string;
  label: string;
  url: string;
}

export interface ContactFormValues {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  links: ContactLinkFormRow[];
}

export interface ContactLinkFieldError {
  readonly label?: string;
  readonly url?: string;
}

export interface ContactFormFieldErrors {
  readonly fullName?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly location?: string;
  readonly links?: Readonly<Record<number, ContactLinkFieldError>>;
  readonly root?: string;
}

export type ContactFormValidationResult =
  | { readonly ok: true; readonly contact: Contact }
  | { readonly ok: false; readonly fieldErrors: ContactFormFieldErrors };

export function contactToFormValues(contact: Contact): ContactFormValues {
  return {
    fullName: contact.fullName,
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    location: contact.location ?? '',
    links: contact.links.map((link) => ({
      id: link.id,
      label: link.label,
      url: link.url,
    })),
  };
}

export function getSafePreviewHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  return isSafeContactUrl(trimmed) ? trimmed : null;
}

export function validateAndNormalizeContactForm(
  values: ContactFormValues,
): ContactFormValidationResult {
  const fullName = values.fullName.trim();
  const email = values.email.trim();
  const phone = values.phone.trim();
  const location = values.location.trim();

  const candidate: Record<string, unknown> = {
    fullName,
    links: values.links.map((link) => ({
      id: link.id,
      label: link.label.trim(),
      url: link.url.trim(),
    })),
  };

  if (email.length > 0) {
    candidate.email = email;
  }
  if (phone.length > 0) {
    candidate.phone = phone;
  }
  if (location.length > 0) {
    candidate.location = location;
  }

  const parsed = contactSchema.safeParse(candidate);
  const missingFullName = fullName.length === 0;
  if (parsed.success && !missingFullName) {
    return { ok: true, contact: parsed.data };
  }

  let fullNameError: string | undefined = missingFullName
    ? 'Full name is required — enter your name, for example Jordan Taylor.'
    : undefined;
  let emailError: string | undefined;
  let phoneError: string | undefined;
  let locationError: string | undefined;
  let rootError: string | undefined;
  const linkErrors: Record<number, { label?: string; url?: string }> = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [head, indexOrField, nestedField] = issue.path;
      if (head === 'fullName' && !fullNameError) {
        fullNameError =
          fullName.length > MAX_FULL_NAME_LENGTH
            ? `Full name must be ${MAX_FULL_NAME_LENGTH} characters or fewer (currently ${fullName.length.toLocaleString('en-US')}), for example Jordan Taylor.`
            : issue.message;
      } else if (head === 'email' && !emailError) {
        emailError = issue.message;
      } else if (head === 'phone' && !phoneError) {
        phoneError =
          phone.length > MAX_PHONE_LENGTH
            ? `Phone must be ${MAX_PHONE_LENGTH} characters or fewer (currently ${phone.length.toLocaleString('en-US')}), for example +1 555-0100.`
            : issue.message;
      } else if (head === 'location' && !locationError) {
        locationError =
          location.length > MAX_LOCATION_LENGTH
            ? `Location must be ${MAX_LOCATION_LENGTH} characters or fewer (currently ${location.length.toLocaleString('en-US')}), for example Seattle, WA.`
            : issue.message;
      } else if (head === 'links' && typeof indexOrField === 'number') {
        const existing = linkErrors[indexOrField] ?? {};
        const rowLabelLen = (values.links[indexOrField]?.label ?? '').trim().length;
        if (nestedField === 'label' && !existing.label) {
          existing.label =
            rowLabelLen > MAX_LINK_LABEL_LENGTH
              ? `Link label must be ${MAX_LINK_LABEL_LENGTH} characters or fewer (currently ${rowLabelLen.toLocaleString('en-US')}), for example GitHub.`
              : issue.message;
        } else if (nestedField === 'url' && !existing.url) {
          existing.url = issue.message;
        } else if (!existing.url) {
          existing.url = issue.message;
        }
        linkErrors[indexOrField] = existing;
      } else if (!rootError) {
        rootError = issue.message;
      }
    }
  }

  const fieldErrors: ContactFormFieldErrors = {
    ...(fullNameError ? { fullName: fullNameError } : {}),
    ...(emailError ? { email: emailError } : {}),
    ...(phoneError ? { phone: phoneError } : {}),
    ...(locationError ? { location: locationError } : {}),
    ...(Object.keys(linkErrors).length > 0 ? { links: linkErrors } : {}),
    ...(rootError ? { root: rootError } : {}),
  };

  return { ok: false, fieldErrors };
}
