import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createId } from '../../modules/core';
import type { Contact } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { ContactForm } from './ContactForm';
import {
  contactToFormValues,
  getSafePreviewHref,
  validateAndNormalizeContactForm,
} from './contactFormModel';

describe('ContactForm (RF-068)', () => {
  it('validates and saves valid contact edits to local IndexedDB storage', async () => {
    const created = await resumeRepository.create({ title: 'Contact Save Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const githubLinkId = createId();
    const mailLinkId = createId();

    const validated = validateAndNormalizeContactForm({
      fullName: '  Jordan Taylor  ',
      email: '  jordan@example.invalid  ',
      phone: ' +1 555-0100 ',
      location: ' Seattle, WA ',
      links: [
        {
          id: githubLinkId,
          label: ' GitHub ',
          url: ' https://example.invalid/jordan ',
        },
        {
          id: mailLinkId,
          label: ' Direct Email ',
          url: ' mailto:jordan@example.invalid ',
        },
      ],
    });

    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const updated = await resumeRepository.update(created.value.id, created.value.revision, {
      contact: validated.contact,
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    expect(reloaded.value.contact).toEqual({
      fullName: 'Jordan Taylor',
      email: 'jordan@example.invalid',
      phone: '+1 555-0100',
      location: 'Seattle, WA',
      links: [
        { id: githubLinkId, label: 'GitHub', url: 'https://example.invalid/jordan' },
        { id: mailLinkId, label: 'Direct Email', url: 'mailto:jordan@example.invalid' },
      ],
    });
  });

  it('rejects invalid email and unsafe link protocols and never activates unsafe URLs', () => {
    const result = validateAndNormalizeContactForm({
      fullName: 'Jordan Taylor',
      email: 'not-an-email',
      phone: '',
      location: '',
      links: [
        { id: 'lnk_bad_1', label: 'XSS', url: 'javascript:alert(1)' },
        { id: 'lnk_bad_2', label: 'Data', url: 'data:text/html,<h1>x</h1>' },
      ],
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.fieldErrors.email).toBeTruthy();
    expect(result.fieldErrors.links?.[0]?.url).toBeTruthy();
    expect(result.fieldErrors.links?.[1]?.url).toBeTruthy();

    expect(getSafePreviewHref('javascript:alert(1)')).toBeNull();
    expect(getSafePreviewHref('data:text/html,test')).toBeNull();
    expect(getSafePreviewHref('file:///etc/passwd')).toBeNull();
    expect(getSafePreviewHref('not a url')).toBeNull();
    expect(getSafePreviewHref('https://example.invalid/ok')).toBe('https://example.invalid/ok');
  });

  it('activates safe links in rendered markup and keeps invalid links strictly inactive', () => {
    const contactWithMixedLinks = {
      fullName: 'Jordan Taylor',
      email: 'jordan@example.invalid',
      links: [
        { id: 'lnk_safe', label: 'Portfolio', url: 'https://example.invalid/jordan' },
        { id: 'lnk_unsafe', label: 'Unsafe', url: 'javascript:alert(1)' },
      ],
    } as Contact;

    const formValues = contactToFormValues(contactWithMixedLinks);
    expect(formValues.links).toHaveLength(2);

    const html = renderToStaticMarkup(
      <ContactForm
        initialContact={contactWithMixedLinks}
        saving={false}
        onSaveContact={() => {}}
      />,
    );

    expect(html).toContain(
      'href="https://example.invalid/jordan" target="_blank" rel="noopener noreferrer" data-link-state="active"',
    );
    expect(html).not.toContain('href="javascript:alert(1)"');
    expect(html).toContain('data-link-state="inactive"');
    expect(html).toContain('Link inactive: enter a valid https://, http://, or mailto: URL');
  });
});
