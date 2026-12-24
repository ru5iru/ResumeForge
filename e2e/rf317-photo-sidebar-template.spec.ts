import { expect, test } from '@playwright/test';
import { compile, makeAvatarPng, samplePhoto } from './helpers/photoTemplates';

// RF-317: Photo sidebar template (two columns, real BusyTeX compile, ATS reading order).

test.describe('RF-317: Photo sidebar template', () => {
  test('puts the photo in the left sidebar, keeps the main column readable first, and flags no failures', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await page.getByLabel('Choose headshot file').setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: await makeAvatarPng(page),
    });
    await page.getByRole('button', { name: 'Use this photo' }).click();
    await expect(page.locator('[data-slot="photo-preview"]')).toBeVisible();

    await page.getByRole('link', { name: 'Templates' }).click();
    const card = page.locator('[data-slot="template-card"][data-template-id="photoSidebar"]');
    await expect(card).toBeVisible();
    await expect(card).toContainText(/two columns/i);
    const thumb = card.locator('[data-slot="template-compiled-preview"]');
    await thumb.scrollIntoViewIfNeeded();
    await expect
      .poll(() => thumb.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBe(420);
    await card.getByRole('button', { name: 'Use Photo sidebar' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Applied photoSidebar/i }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Open editor' }).first().click();

    await compile(page);
    await expect.poll(async () => (await samplePhoto(page)) !== null).toBe(true);
    const photo = (await samplePhoto(page))!;
    // The photo is in the left column, round, and clearly left of the page centre.
    expect(photo.leftOfPhotoCentreY).toBeLessThan(photo.pageWidth * 0.3);
    expect(photo.leftOfPhotoCentreY + photo.width).toBeLessThan(photo.pageWidth * 0.5);
    expect(Math.abs(photo.width - photo.height)).toBeLessThan(8);
    expect(photo.topLeftBlue).toBe(false);

    const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
    await expect(atsPanel).toBeVisible();
    await atsPanel.getByRole('button', { name: 'Inspect extracted text' }).click();
    const extracted = await atsPanel
      .locator('[data-slot="ats-extracted-text-inspector"]')
      .innerText();
    // The sidebar is stamped onto page 1 at shipout, so extraction reads name and contact, then the
    // main column in order, then the short sidebar lists.
    let last = -1;
    for (const anchor of ['Jordan Taylor', 'Summary', 'Experience', 'Skills']) {
      const idx = extracted.indexOf(anchor, last + 1);
      expect(idx, `anchor ${anchor} missing or out of order`).toBeGreaterThan(last);
      last = idx;
    }
    expect(extracted.indexOf('example.invalid')).toBeLessThan(extracted.indexOf('Summary'));
    await expect(atsPanel).not.toContainText(/Fail:\s*[1-9]/i);
  });

  test('without a photo the sidebar keeps its skills and compiles with no image', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await page.locator('[data-template-option="photoSidebar"]').click();
    await compile(page);
    expect(await samplePhoto(page)).toBeNull();
  });

  test('both photo templates compile with a photo at every option extreme without overfull lines', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.goto('/#/');
    const results = await page.evaluate(async () => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { OPTION_EXTREME_SCENARIOS } =
        await import('/src/modules/templates/templateMatrixScenarios.ts');
      const { defaultTemplateRegistry } = await import('/src/modules/templates/defaultRegistry.ts');
      const { buildCompileAssets } = await import('/src/modules/compiler/index.ts');

      // A real (decodable) JPEG, drawn here.
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 400;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#2c6fbb';
      g.fillRect(0, 0, 400, 400);
      const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.8));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      const photo = { jpegBase64: btoa(binary), widthPx: 400, heightPx: 400 };

      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });
      const out: Array<{
        id: string;
        scenario: string;
        status: string;
        overfull: string[];
        logBytes: number;
      }> = [];
      try {
        await adapter.initialize();
        for (const id of ['photoHeader', 'photoSidebar'] as const) {
          const lookup = defaultTemplateRegistry.get(id);
          if (!lookup.ok) throw new Error(`missing ${id}`);
          for (const scenario of OPTION_EXTREME_SCENARIOS) {
            const built = scenario.buildDocument();
            const doc = { ...built, layout: { ...built.layout, templateId: id }, photo };
            const source = lookup.template.render(doc).source;
            const res = await adapter.compile({
              jobId: `${id}-${scenario.name}`,
              source,
              assets: buildCompileAssets(photo, source),
              timeoutMs: 60_000,
            });
            const log = res.status === 'success' ? res.log : '';
            out.push({
              id,
              scenario: scenario.name,
              status: res.status,
              logBytes: log.length,
              overfull: (log.match(/Overfull \\hbox \(([0-9.]+)pt/g) ?? []).filter(
                (line) => Number(/([0-9.]+)pt/.exec(line)![1]) > 3,
              ),
            });
          }
        }
      } finally {
        adapter.dispose();
      }
      return out;
    });
    expect(results.length).toBeGreaterThanOrEqual(4);
    for (const item of results) {
      expect(item.status, `${item.id} ${item.scenario}`).toBe('success');
      expect(item.logBytes, `${item.id} ${item.scenario} log`).toBeGreaterThan(200);
      expect(item.overfull, `${item.id} ${item.scenario} overfull`).toEqual([]);
    }
  });

  test('a long resume flows over several pages without losing content', async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto('/#/');
    const result = await page.evaluate(async () => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { createSyntheticFullResumeFixture } =
        await import('/src/modules/templates/templateTestFixture.ts');
      const { defaultTemplateRegistry } = await import('/src/modules/templates/defaultRegistry.ts');
      const { extractPdfTextByPage } = await import('/src/modules/validation/pdfTextExtractor.ts');
      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 60_000,
      });
      try {
        await adapter.initialize();
        const base = createSyntheticFullResumeFixture();
        const template = base.experience[0]!;
        const experience = Array.from({ length: 14 }, (_, i) => ({
          ...template,
          id: `long-${i}`,
          company: `Synthetic Systems Corp ${i + 1}`,
          bullets: [0, 1, 2].map((b) => ({
            id: `long-${i}-${b}`,
            text: `Role ${i + 1} bullet ${b + 1}: designed and operated deterministic browser-first compilation pipelines with strict memory bounds, reproducible asset manifests and full text extraction checks across several templates.`,
          })),
        }));
        const doc = { ...base, experience };
        const lookup = defaultTemplateRegistry.get('photoSidebar');
        if (!lookup.ok) throw new Error('missing template');
        const withTemplate = { ...doc, layout: { ...doc.layout, templateId: 'photoSidebar' } };
        const source = lookup.template.render(withTemplate).source;
        const res = await adapter.compile({ jobId: 'long', source, timeoutMs: 90_000 });
        if (res.status !== 'success') return { status: res.status };
        const extraction = await extractPdfTextByPage(res.pdf);
        if (!extraction.ok) return { status: `extract-${extraction.code}` };
        const pages = extraction.extracted.pages;
        const text = extraction.extracted.fullText;
        const bullets = (source.match(/\\item /g) ?? []).length;
        return {
          status: res.status,
          pageCount: pages.length,
          overfullVbox: /Overfull \\vbox/.test(res.log),
          bullets,
          lastBullet: text.includes('Role 14 bullet 3'),
          // Every text item must sit on its page (a hung sidebar box could run off the bottom).
          offPage: pages.flatMap((p) =>
            p.items.filter((it) => it.y < 0 || it.y > p.height || it.x < 0 || it.x > p.width),
          ).length,
        };
      } finally {
        adapter.dispose();
      }
    });
    console.log(JSON.stringify(result));
    expect(result.status).toBe('success');
    expect(result.pageCount).toBeGreaterThanOrEqual(3);
    expect(result.overfullVbox).toBe(false);
    expect(result.lastBullet).toBe(true);
    expect(result.offPage).toBe(0);
  });
});
