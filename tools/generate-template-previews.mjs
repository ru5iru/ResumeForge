#!/usr/bin/env node
/**
 * Generates the template gallery thumbnails from REAL compiled output (RF-211, RF-266, RF-267).
 *
 * For every registered template in `defaultTemplateRegistry`, it opens the built-in sample
 * resume in Chromium, selects the template, compiles it with the local BusyTeX WebAssembly
 * engine, exports the PDF, rasterises page 1 via `pdfjs-dist` at 3× supersampled width
 * (1260 px) box-filtered down to 420 px, and encodes a deterministic 4-bit (16-colour)
 * indexed PNG (`<= 13,000 B`) plus `public/template-previews/manifest.json`.
 *
 * Zero external CLI dependencies (`pdftoppm` and ImageMagick are not required).
 * If `BASE_URL` is not already reachable, a temporary local Vite dev server is started
 * automatically and stopped on exit.
 *
 *   node tools/generate-template-previews.mjs
 */
/* global document, indexedDB -- used inside page.evaluate callbacks, which run in the browser */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { encodeQuantized4BitPng } from './quantizedPngEncoder.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'template-previews');
const DEFAULT_PORT = 4178;
const BASE_URL = (process.env.BASE_URL ?? `http://127.0.0.1:${DEFAULT_PORT}`).replace(/\/$/, '');
const THUMB_WIDTH = 420;
const SUPERSAMPLE = 3;
const MAX_PREVIEW_BYTES = 13_000;

async function isReachable(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureDevServer(baseUrl) {
  if (await isReachable(baseUrl)) {
    return null;
  }
  const parsed = new URL(baseUrl);
  const port = parsed.port || String(DEFAULT_PORT);
  const child = spawn(
    process.execPath,
    ['./node_modules/vite/bin/vite.js', '--host', parsed.hostname, '--port', port, '--strictPort'],
    { cwd: ROOT, stdio: 'pipe' },
  );
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (await isReachable(baseUrl)) {
      return child;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error(`Timed out waiting for Vite server at ${baseUrl}`);
}

mkdirSync(OUT_DIR, { recursive: true });
const work = mkdtempSync(path.join(tmpdir(), 'rf-previews-'));
const spawnedServer = await ensureDevServer(BASE_URL);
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
    return defaultTemplateRegistry
      .list()
      .map((meta) => ({ id: meta.id, supportsPhoto: Boolean(meta.supportsPhoto) }));
  });
  await discoveryContext.close();

  const onlyFilter = process.env.ONLY_TEMPLATES
    ? new Set(
        process.env.ONLY_TEMPLATES.split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      )
    : null;
  let existingManifest = null;
  try {
    existingManifest = JSON.parse(readFileSync(path.join(OUT_DIR, 'manifest.json'), 'utf8'));
  } catch {
    existingManifest = null;
  }

  for (const { id, supportsPhoto } of templateIds) {
    if (onlyFilter && !onlyFilter.has(id) && existingManifest?.templates?.[id]) {
      manifest.templates[id] = existingManifest.templates[id];
      continue;
    }

    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/#/`);
    await page
      .getByRole('link', { name: /Try a sample resume/ })
      .or(page.getByRole('button', { name: /Try a sample resume/ }))
      .first()
      .click();
    await page.waitForURL(/#\/editor\//);
    if (supportsPhoto) {
      // Photo templates are previewed with a synthetic avatar added through the real Headshot box.
      const avatar = await page.evaluate(async () => {
        const c = document.createElement('canvas');
        c.width = 500;
        c.height = 500;
        const g = c.getContext('2d');
        g.fillStyle = '#9fb6cf';
        g.fillRect(0, 0, 500, 500);
        g.fillStyle = '#e8c9ac';
        g.beginPath();
        g.arc(250, 200, 90, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#5b6f86';
        g.beginPath();
        g.ellipse(250, 470, 170, 120, 0, 0, Math.PI * 2);
        g.fill();
        const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return btoa(binary);
      });
      await page.getByLabel('Choose headshot file').setInputFiles({
        name: 'avatar.png',
        mimeType: 'image/png',
        buffer: Buffer.from(avatar, 'base64'),
      });
      await page.getByRole('button', { name: 'Use this photo' }).click();
      await page.locator('[data-slot="photo-preview"]').waitFor();
    }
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
    const pdfBytes = readFileSync(pdfPath);

    // Compute exact LaTeX SHA-256 and rasterise page 1 at 3x supersampled resolution -> 420px
    const { latexSha256, width, height, rgbaArray } = await page.evaluate(
      async ({ templateId, pdfByteList, thumbWidth, supersample }) => {
        const { defaultTemplateRegistry } = await import('/src/modules/templates/index.ts');
        const { loadPdfJsWithWorker } = await import('/src/modules/validation/pdfjsLoader.ts');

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
        const source = found.template.render({
          ...documents[0],
          layout: { ...documents[0].layout, templateId },
        }).source;
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
        const shaHex = [...new Uint8Array(digest)]
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

        const { pdfjs, worker } = await loadPdfJsWithWorker();
        const loadingTask = pdfjs.getDocument({
          data: new Uint8Array(pdfByteList),
          ...(worker ? { worker } : {}),
        });
        try {
          const pdfDoc = await loadingTask.promise;
          const page1 = await pdfDoc.getPage(1);
          const baseViewport = page1.getViewport({ scale: 1 });
          const targetHeight = Math.round((baseViewport.height * thumbWidth) / baseViewport.width);
          const hiWidth = thumbWidth * supersample;
          const hiHeight = targetHeight * supersample;
          const renderScale = hiWidth / baseViewport.width;
          const hiViewport = page1.getViewport({ scale: renderScale });

          const canvas = document.createElement('canvas');
          canvas.width = hiWidth;
          canvas.height = hiHeight;
          const ctx = canvas.getContext('2d', { alpha: false });
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, hiWidth, hiHeight);
          await page1.render({ canvasContext: ctx, viewport: hiViewport, canvas }).promise;

          const hiData = ctx.getImageData(0, 0, hiWidth, hiHeight).data;
          const out = new Uint8Array(thumbWidth * targetHeight * 4);
          const area = supersample * supersample;
          for (let y = 0; y < targetHeight; y += 1) {
            for (let x = 0; x < thumbWidth; x += 1) {
              let sumR = 0;
              let sumG = 0;
              let sumB = 0;
              for (let sy = 0; sy < supersample; sy += 1) {
                const rowBase = ((y * supersample + sy) * hiWidth + x * supersample) * 4;
                for (let sx = 0; sx < supersample; sx += 1) {
                  const p = rowBase + sx * 4;
                  sumR += hiData[p];
                  sumG += hiData[p + 1];
                  sumB += hiData[p + 2];
                }
              }
              const dst = (y * thumbWidth + x) * 4;
              out[dst] = Math.round(sumR / area);
              out[dst + 1] = Math.round(sumG / area);
              out[dst + 2] = Math.round(sumB / area);
              out[dst + 3] = 255;
            }
          }

          return {
            latexSha256: shaHex,
            width: thumbWidth,
            height: targetHeight,
            rgbaArray: Array.from(out),
          };
        } finally {
          await loadingTask.destroy();
          worker?.destroy();
        }
      },
      {
        templateId: id,
        pdfByteList: Array.from(pdfBytes),
        thumbWidth: THUMB_WIDTH,
        supersample: SUPERSAMPLE,
      },
    );
    await context.close();

    const pngBytes = encodeQuantized4BitPng({
      width,
      height,
      rgba: Uint8Array.from(rgbaArray),
    });
    if (pngBytes.length > MAX_PREVIEW_BYTES) {
      throw new Error(
        `Preview ${id}.png is ${pngBytes.length} B, exceeding MAX_PREVIEW_BYTES (${MAX_PREVIEW_BYTES} B)`,
      );
    }

    const pngPath = path.join(OUT_DIR, `${id}.png`);
    writeFileSync(pngPath, pngBytes);
    const pdfSha256 = createHash('sha256').update(pdfBytes).digest('hex');
    manifest.templates[id] = { file: `${id}.png`, latexSha256, pdfSha256, width: THUMB_WIDTH };
    console.log(`${id}: ${pngBytes.length} bytes (${width}x${height})`);
  }

  writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
} finally {
  await browser.close();
  spawnedServer?.kill();
  rmSync(work, { recursive: true, force: true });
}
