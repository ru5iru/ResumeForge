import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterAll, describe, expect, it } from 'vitest';
import { createId, TEMPLATE_IDS, type ResumeDocument, type TemplateId } from '../../modules/core';
import {
  BUILTIN_TEMPLATES,
  createTemplateRegistry,
  defaultTemplateRegistry,
  type ResumeTemplateDefinition,
  type TemplateRegistry,
} from '../../modules/templates';
import { createSampleResume } from '../dashboard/createSampleResume';
import { createDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';
import { evaluateTemplateSelection } from './templateGalleryModel';

const MAX_PREVIEW_BYTES_EACH = 13_000;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const pngs = import.meta.glob<string>('../../../public/template-previews/*.png', {
  query: '?inline',
  import: 'default',
  eager: true,
});
const manifestFiles = import.meta.glob<string>('../../../public/template-previews/manifest.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

interface ManifestEntry {
  readonly file: string;
  readonly latexSha256: string;
  readonly pdfSha256: string;
  readonly width: number;
}

interface Manifest {
  readonly templates: Record<string, ManifestEntry>;
}

function decodeDataUrlBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

async function validateRegistryAndPreviews(input: {
  readonly expectedIds: readonly string[];
  readonly registry: TemplateRegistry;
  readonly manifest: Manifest;
  readonly pngBytesByFile: Readonly<Record<string, Uint8Array>>;
  readonly sampleDocument: ResumeDocument;
  readonly maxPreviewBytesEach: number;
}): Promise<{ readonly ok: true } | { readonly ok: false; readonly errors: readonly string[] }> {
  const errors: string[] = [];
  const registeredIds = input.registry.list().map((meta) => meta.id as string);

  for (const id of input.expectedIds) {
    if (!registeredIds.includes(id)) {
      errors.push(`Template "${id}" is not registered in the template registry.`);
    }
  }
  for (const id of registeredIds) {
    if (!input.expectedIds.includes(id)) {
      errors.push(`Registered template "${id}" is missing from expectedIds.`);
    }
  }

  const manifestIds = Object.keys(input.manifest.templates);
  for (const id of registeredIds) {
    const entry = input.manifest.templates[id];
    if (!entry) {
      errors.push(`Template "${id}" is missing from template-previews/manifest.json.`);
      continue;
    }
    const bytes = input.pngBytesByFile[entry.file];
    if (!bytes) {
      errors.push(`Thumbnail file "${entry.file}" for template "${id}" is missing.`);
      continue;
    }
    const magic = [...bytes.subarray(0, 8)];
    if (magic.length !== 8 || magic.some((b, idx) => b !== PNG_MAGIC[idx])) {
      errors.push(`Thumbnail "${entry.file}" is not a valid PNG file.`);
    }
    if (bytes.length > input.maxPreviewBytesEach) {
      errors.push(
        `Thumbnail "${entry.file}" (${bytes.length} B) exceeds per-preview limit (${input.maxPreviewBytesEach} B).`,
      );
    }
    if (!/^[0-9a-f]{64}$/.test(entry.pdfSha256)) {
      errors.push(`Manifest entry for "${id}" has invalid pdfSha256.`);
    }
    const found = input.registry.get(id);
    if (found.ok) {
      const selection = evaluateTemplateSelection(
        input.sampleDocument,
        id as TemplateId,
        null,
        input.registry,
      );
      const nextLayout =
        selection.kind === 'applied'
          ? selection.nextLayout
          : { ...input.sampleDocument.layout, templateId: id as TemplateId };
      // Photo templates are previewed with a headshot (tools/generate-template-previews.mjs adds
      // one). The LaTeX only refers to photo.jpg, so any photo gives the same source.
      const previewPhoto = found.template.metadata.supportsPhoto
        ? { jpegBase64: '/9j/AAAA', widthPx: 400, heightPx: 400 }
        : undefined;
      const source = found.template.render({
        ...input.sampleDocument,
        layout: nextLayout,
        ...(previewPhoto ? { photo: previewPhoto } : {}),
      }).source;
      const sha = await sha256Hex(source);
      if (entry.latexSha256 !== sha) {
        errors.push(`Thumbnail for "${id}" is stale (latexSha256 mismatch).`);
      }
    }
  }

  for (const id of manifestIds) {
    if (!registeredIds.includes(id)) {
      errors.push(`Manifest contains unregistered template "${id}".`);
    }
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

const manifestRaw = Object.values(manifestFiles)[0];
if (manifestRaw === undefined) throw new Error('public/template-previews/manifest.json is missing');
const manifest = JSON.parse(manifestRaw) as Manifest;
const committedPngBytesByFile: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(pngs).map(([key, dataUrl]) => [
    key.replace('../../../public/template-previews/', ''),
    decodeDataUrlBytes(dataUrl),
  ]),
);

const db = createDatabase({
  name: `resumeforge-previews-${createId()}`,
  indexedDB: new IDBFactory(),
  IDBKeyRange,
});
afterAll(async () => {
  db.close();
  await db.delete();
});

describe('template thumbnails come from real compiled output (RF-211, RF-266)', () => {
  it('validates every registered template has a fresh, valid PNG thumbnail matching current template source', async () => {
    const created = await createSampleResume(createResumeRepository(db));
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const result = await validateRegistryAndPreviews({
      expectedIds: TEMPLATE_IDS,
      registry: defaultTemplateRegistry,
      manifest,
      pngBytesByFile: committedPngBytesByFile,
      sampleDocument: created.value,
      maxPreviewBytesEach: MAX_PREVIEW_BYTES_EACH,
    });
    expect(result).toEqual({ ok: true });
  });

  it('requires a stub template to be both registered and paired with a valid thumbnail + manifest hash before passing', async () => {
    const created = await createSampleResume(createResumeRepository(db));
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const stubId = 'stub-template' as unknown as TemplateId;
    const expectedWithStub = [...TEMPLATE_IDS, stubId];

    // Step 1: Added to expected schema IDs, but NOT registered yet -> must fail
    const step1 = await validateRegistryAndPreviews({
      expectedIds: expectedWithStub,
      registry: defaultTemplateRegistry,
      manifest,
      pngBytesByFile: committedPngBytesByFile,
      sampleDocument: created.value,
      maxPreviewBytesEach: MAX_PREVIEW_BYTES_EACH,
    });
    expect(step1.ok).toBe(false);
    if (!step1.ok) {
      expect(step1.errors.join(' ')).toContain('not registered');
    }

    const stubTemplate: ResumeTemplateDefinition = {
      metadata: {
        id: stubId,
        version: '1.0.0',
        name: 'Stub',
        description: 'Synthetic stub template for RF-266 verification.',
        engine: 'pdflatex',
        requiredPackages: ['fontenc', 'inputenc', 'lmodern', 'geometry', 'hyperref'],
        singleColumn: true,
        recommendedMaxPages: 1,
        bestFor: 'Stub test roles',
        typicalLength: '1 page',
        density: 'compact',
        recommendedSectionOrder: ['summary', 'experience'],
        syntheticPreview: {
          id: stubId,
          sampleName: 'Alex Example',
          sampleRole: 'Engineer',
          typographyNote: 'Stub specimen',
          sampleLines: ['SUMMARY'],
        },
        specimenClasses: {
          sheet: 'font-sans text-left',
          name: 'text-sm',
          role: 'text-xs',
          list: 'text-xs',
        },
      },
      render(doc) {
        return {
          templateId: stubId,
          templateVersion: '1.0.0',
          engine: 'pdflatex',
          source: `\\documentclass{article}\\begin{document}${doc.contact.fullName}\\end{document}\n`,
        };
      },
    };
    const registryWithStub = createTemplateRegistry([...BUILTIN_TEMPLATES, stubTemplate]);

    // Step 2: Registered in registry, but missing thumbnail & manifest entry -> must fail
    const step2 = await validateRegistryAndPreviews({
      expectedIds: expectedWithStub,
      registry: registryWithStub,
      manifest,
      pngBytesByFile: committedPngBytesByFile,
      sampleDocument: created.value,
      maxPreviewBytesEach: MAX_PREVIEW_BYTES_EACH,
    });
    expect(step2.ok).toBe(false);
    if (!step2.ok) {
      expect(step2.errors.join(' ')).toContain('missing from template-previews/manifest.json');
    }

    // Step 3: Registered AND paired with a valid PNG thumbnail + matching latexSha256 -> passes
    const stubLatexSha = await sha256Hex(
      stubTemplate.render({
        ...created.value,
        layout: { ...created.value.layout, templateId: stubId },
      }).source,
    );
    const minimalPng = new Uint8Array([...PNG_MAGIC, 0x00, 0x00, 0x00, 0x00]);
    const step3 = await validateRegistryAndPreviews({
      expectedIds: expectedWithStub,
      registry: registryWithStub,
      manifest: {
        templates: {
          ...manifest.templates,
          [stubId]: {
            file: 'stub-template.png',
            latexSha256: stubLatexSha,
            pdfSha256: 'a'.repeat(64),
            width: 420,
          },
        },
      },
      pngBytesByFile: {
        ...committedPngBytesByFile,
        'stub-template.png': minimalPng,
      },
      sampleDocument: created.value,
      maxPreviewBytesEach: MAX_PREVIEW_BYTES_EACH,
    });
    expect(step3).toEqual({ ok: true });
  });
});
