import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterAll, describe, expect, it } from 'vitest';
import { createId, type TemplateId } from '../../modules/core';
import { defaultTemplateRegistry } from '../../modules/templates';
import { createSampleResume } from '../dashboard/createSampleResume';
import { createDatabase } from '../../modules/storage/db';
import { createResumeRepository } from '../../modules/storage/resumeRepository';

const MAX_PREVIEW_BYTES_EACH = 40_000;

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

interface Manifest {
  readonly templates: Record<
    string,
    { file: string; latexSha256: string; pdfSha256: string; width: number }
  >;
}

const manifestRaw = Object.values(manifestFiles)[0];
if (manifestRaw === undefined) throw new Error('public/template-previews/manifest.json is missing');
const manifest = JSON.parse(manifestRaw) as Manifest;
const db = createDatabase({
  name: `resumeforge-previews-${createId()}`,
  indexedDB: new IDBFactory(),
  IDBKeyRange,
});
afterAll(async () => {
  db.close();
  await db.delete();
});

describe('template thumbnails come from real compiled output (RF-211)', () => {
  const ids = defaultTemplateRegistry.list().map((meta) => meta.id);

  it('has a manifest entry and a valid PNG for every template', () => {
    expect(Object.keys(manifest.templates).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      const entry = manifest.templates[id];
      expect(entry).toBeDefined();
      const dataUrl = pngs[`../../../public/template-previews/${entry!.file}`];
      expect(dataUrl, `${entry!.file} is missing`).toBeDefined();
      const base64 = dataUrl!.split(',')[1] ?? '';
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      expect(bytes.length).toBeLessThanOrEqual(MAX_PREVIEW_BYTES_EACH);
      expect(entry!.pdfSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('is up to date: each thumbnail was compiled from the current template source', async () => {
    const created = await createSampleResume(createResumeRepository(db));
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    for (const id of ids) {
      const found = defaultTemplateRegistry.get(id);
      expect(found.ok).toBe(true);
      if (!found.ok) continue;
      const source = found.template.render({
        ...created.value,
        layout: { ...created.value.layout, templateId: id as TemplateId },
      }).source;
      const sha = await sha256Hex(source);
      expect(
        manifest.templates[id]?.latexSha256,
        `Thumbnail for "${id}" is stale. Run: node tools/generate-template-previews.mjs (see its header).`,
      ).toBe(sha);
    }
  });
});
