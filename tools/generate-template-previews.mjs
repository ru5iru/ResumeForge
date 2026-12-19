#!/usr/bin/env node
/**
 * Generates the template gallery thumbnails from REAL compiled output (RF-211).
 *
 * For every template it opens the built-in sample resume in the running app, selects the
 * template, compiles it with the offline BusyTeX engine, exports the PDF exactly as a person
 * would, rasterises page 1 with `pdftoppm`, and writes `public/template-previews/<id>.png`
 * plus `manifest.json`. The manifest records a SHA-256 of the LaTeX source each thumbnail came
 * from; `src/components/templates/templatePreviews.test.ts` fails when a template changes and
 * its thumbnail was not regenerated.
 *
 * Prerequisites: `npm run stage:compiler`, `npm run dev` (or any server) and poppler's
 * `pdftoppm` plus ImageMagick `convert` on PATH.
 *
 *   BASE_URL=http://127.0.0.1:4173 node tools/generate-template-previews.mjs
 *
 * Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to use an already installed Chromium.
 */
/* global document, indexedDB -- used inside page.evaluate callbacks, which run in the browser */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'template-previews');
const BASE_URL = (process.env.BASE_URL ?? 'http://127.0.0.1:4173').replace(/\/$/, '');
const THUMB_WIDTH = 420;

mkdirSync(OUT_DIR, { recursive: true });
const work = mkdtempSync(path.join(tmpdir(), 'rf-previews-'));
const launchOptions = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
  : {};
const browser = await chromium.launch(launchOptions);
const manifest = { generatedBy: 'tools/generate-template-previews.mjs', templates: {} };

try {
  const discoveryContext = await browser.newContext();
  const discoveryPage = await discoveryContext.newPage();
  await discoveryPage.goto(`${BASE_URL}/#/`);
  const templateIds = await discoveryPage.evaluate(async () => {
    const { defaultTemplateRegistry } = await import('/src/modules/templates/index.ts');
    return defaultTemplateRegistry.list().map((meta) => meta.id);
  });
  await discoveryContext.close();

  for (const id of templateIds) {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/#/`);
    await page
      .getByRole('link', { name: /Try a sample resume/ })
      .or(page.getByRole('button', { name: /Try a sample resume/ }))
      .first()
      .click();
    await page.waitForURL(/#\/editor\//);
    await page.locator(`[data-template-option="${id}"]`).click();
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await page.locator('[data-slot="pdf-viewer"]').waitFor({ timeout: 120_000 });
    const exportButton = page.getByRole('button', { name: 'Export PDF' });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('button')].some(
          (b) => b.textContent?.trim() === 'Export PDF' && !b.disabled,
        ),
      undefined,
      { timeout: 120_000 },
    );
    const downloadPromise = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloadPromise;
    const pdfPath = path.join(work, `${id}.pdf`);
    await download.saveAs(pdfPath);

    // Hash of the exact LaTeX source this PDF was compiled from.
    const latexSha256 = await page.evaluate(async (templateId) => {
      const { defaultTemplateRegistry } = await import('/src/modules/templates/index.ts');
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open('resumeforge');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const documents = await new Promise((resolve, reject) => {
        const req = db.transaction('resumes').objectStore('resumes').getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      const found = defaultTemplateRegistry.get(templateId);
      if (!found.ok) throw new Error(found.error.message);
      const source = found.template.render(documents[0]).source;
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }, id);
    await context.close();

    const prefix = path.join(work, id);
    execFileSync('pdftoppm', [
      '-png',
      '-r',
      '110',
      '-f',
      '1',
      '-l',
      '1',
      '-singlefile',
      pdfPath,
      prefix,
    ]);
    const png = path.join(OUT_DIR, `${id}.png`);
    execFileSync('convert', [
      `${prefix}.png`,
      '-resize',
      `${THUMB_WIDTH}x`,
      '-colors',
      '24',
      '-strip',
      png,
    ]);
    const pdfSha256 = createHash('sha256').update(readFileSync(pdfPath)).digest('hex');
    manifest.templates[id] = { file: `${id}.png`, latexSha256, pdfSha256, width: THUMB_WIDTH };
    console.log(`${id}: ${readFileSync(png).length} bytes`);
  }
  writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
