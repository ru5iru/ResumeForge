import { describe, expect, it } from 'vitest';
import { defaultTemplateRegistry } from './defaultRegistry';
import { createSyntheticFullResumeFixture } from './templateTestFixture';

describe('blank full name (RF-247)', () => {
  it.each(['classic', 'modern', 'professional', 'academic'] as const)(
    '%s never prints the private resume title',
    (templateId) => {
      const base = createSyntheticFullResumeFixture();
      const document = {
        ...base,
        title: 'PRIVATE-DRAFT-TITLE',
        contact: { ...base.contact, fullName: '  ' },
        layout: { ...base.layout, templateId },
      };
      const result = defaultTemplateRegistry.render(document);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.source).not.toContain('PRIVATE-DRAFT-TITLE');
    },
  );
});
