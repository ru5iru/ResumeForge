import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument } from '../core';
import { createTemplateRegistry, type ResumeTemplateDefinition } from './templateRegistry';

const stubClassicTemplate: ResumeTemplateDefinition = {
  metadata: {
    id: 'classic',
    version: '1.0.0',
    name: 'Classic',
    description: 'Single-column classic template',
    engine: 'pdflatex',
    requiredPackages: ['fontenc', 'inputenc', 'lmodern', 'geometry', 'hyperref'],
    singleColumn: true,
  },
  render(doc) {
    return {
      templateId: 'classic',
      templateVersion: '1.0.0',
      engine: 'pdflatex',
      source: `% ${doc.title}`,
    };
  },
};

describe('createTemplateRegistry (RF-090)', () => {
  it('resolves registered templates with pinned semver version and engine requirements', () => {
    const registry = createTemplateRegistry([stubClassicTemplate]);
    expect(registry.list()).toEqual([stubClassicTemplate.metadata]);

    const found = registry.get('classic', '1.0.0');
    expect(found.ok).toBe(true);
    if (!found.ok) return;
    expect(found.template.metadata.engine).toBe('pdflatex');
    expect(found.template.metadata.version).toBe('1.0.0');

    const doc = createEmptyResumeDocument('Registry Render Test');
    const rendered = registry.render(doc);
    expect(rendered.ok).toBe(true);
    if (rendered.ok) {
      expect(rendered.value.templateId).toBe('classic');
      expect(rendered.value.templateVersion).toBe('1.0.0');
    }
  });

  it('fails clearly on unknown template IDs and pinned version mismatches', () => {
    const registry = createTemplateRegistry([stubClassicTemplate]);

    const unknown = registry.get('nonexistent-template');
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.error.code).toBe('UNKNOWN_TEMPLATE_ID');
      expect(unknown.error.message).toContain('nonexistent-template');
      expect(unknown.error.availableIds).toEqual(['classic']);
    }

    const mismatch = registry.get('classic', '2.0.0');
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) {
      expect(mismatch.error.code).toBe('VERSION_MISMATCH');
      expect(mismatch.error.pinnedVersion).toBe('1.0.0');
      expect(mismatch.error.requestedVersion).toBe('2.0.0');
    }

    expect(() =>
      createTemplateRegistry([
        {
          ...stubClassicTemplate,
          metadata: { ...stubClassicTemplate.metadata, version: 'not-semver' },
        },
      ]),
    ).toThrow(/Invalid template version/);
  });
});
