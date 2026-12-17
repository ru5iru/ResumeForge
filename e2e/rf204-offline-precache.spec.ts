import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  buildProductionBundle,
  removeProductionBundle,
  serveProductionBundle,
} from './helpers/productionServer';

const PREFIX = '/ResumeForge/';
const INDICATOR = '[data-slot="offline-readiness-indicator"]';

test.describe('RF-204: offline app shell and compiler precache', () => {
  test.describe.configure({ mode: 'serial' });

  let distDir = '';

  test.beforeAll(() => {
    test.setTimeout(180_000);
    distDir = buildProductionBundle();
  });

  test.afterAll(() => {
    removeProductionBundle(distDir);
  });

  test('reports real readiness, then reloads offline and can edit, compile and export a PDF', async ({
    page,
    context,
  }) => {
    test.setTimeout(300_000);
    const { server, origin } = await serveProductionBundle(distDir, PREFIX);
    try {
      const compilerRequests: string[] = [];
      context.on('request', (request) => {
        if (request.url().includes('/compiler/busytex/')) compilerRequests.push(request.url());
      });
      await page.goto(`${origin}${PREFIX}`);
      const indicator = page.locator(INDICATOR);

      // Nothing large is fetched until the person, told the size, asks for it (RF-251)
      const download = indicator.getByRole('button', { name: 'Download compiler (about 125 MB)' });
      await expect(download).toBeVisible();
      expect(
        await page.evaluate(async () =>
          (await caches.keys()).filter((n) => n.startsWith('resumeforge-compiler-')),
        ),
      ).toEqual([]);
      await page.waitForTimeout(3000);
      expect(compilerRequests).toEqual([]);
      await download.click();

      // Readiness is not claimed until every compiler asset is verified and cached
      await expect(indicator).toHaveAttribute('data-offline-ready', 'true', { timeout: 180_000 });
      await expect(indicator).toContainText('Offline ready');

      // The page really is controlled by the worker and the verified cache holds all 6 assets
      const state = await page.evaluate(async () => {
        const names = await caches.keys();
        const compilerName = names.find((n) => n.startsWith('resumeforge-compiler-'));
        const compilerEntries = compilerName
          ? (await (await caches.open(compilerName)).keys()).length
          : 0;
        return { controlled: Boolean(navigator.serviceWorker.controller), compilerEntries };
      });
      expect(state.controlled).toBe(true);
      expect(state.compilerEntries).toBe(7); // 6 verified assets + the manifest they were verified against

      // Go offline and reload: the shell must come from the cache, not the network
      await context.setOffline(true);
      await page.reload();
      await expect(page.locator(INDICATOR)).toHaveAttribute('data-online', 'false');
      await expect(page.locator(INDICATOR)).toHaveAttribute('data-offline-ready', 'true', {
        timeout: 60_000,
      });
      await expect(page.locator(INDICATOR)).toContainText('Working offline (ready)');

      // Edit offline
      await page.goto(`${origin}${PREFIX}#/create`);
      await page.reload();
      await expect(page.locator('#create-resume-title')).toBeVisible();
      await page.locator('#create-resume-title').fill('RF-204 Offline Resume');
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await page.waitForURL(/#\/editor\//);
      await page.getByLabel('Full name', { exact: true }).fill('Offline Author');
      await page.getByLabel('Email', { exact: true }).fill('offline@example.invalid');
      await page.getByRole('button', { name: 'Save contact' }).click();
      await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

      // Compile with the cached BusyTeX engine, then export
      await page.getByRole('button', { name: 'Compile PDF' }).click();
      const exportPdf = page.getByRole('button', { name: 'Export PDF' });
      await expect(exportPdf).toBeEnabled({ timeout: 120_000 });
      await expect(page.locator('[data-slot="pdf-viewer"] canvas')).toBeVisible();

      const downloadPromise = page.waitForEvent('download');
      await exportPdf.click();
      await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
      const pdfPath = await (await downloadPromise).path();
      expect(readFileSync(pdfPath!).subarray(0, 5).toString('ascii')).toBe('%PDF-');

      const texDownload = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export .tex' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
      expect(readFileSync((await (await texDownload).path())!, 'utf8')).toContain('Offline Author');
    } finally {
      await context.setOffline(false);
      server.close();
    }
  });

  test('a corrupted compiler asset is named, never reported as ready, and Retry recovers', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const tampered = new Set(['compiler/busytex/texlive-basic.js']);
    const { server, origin } = await serveProductionBundle(distDir, PREFIX, tampered);
    try {
      await page.goto(`${origin}${PREFIX}`);
      const indicator = page.locator(INDICATOR);

      await indicator.getByRole('button', { name: /Download compiler/ }).click();
      await expect(indicator).toContainText('Offline compiler setup failed', { timeout: 180_000 });
      await expect(indicator).toHaveAttribute('data-offline-ready', 'false');
      await expect(indicator).not.toContainText(/Offline ready/);
      const retry = indicator.getByRole('button', { name: 'Retry offline setup' });
      await expect(retry).toBeVisible();

      // Nothing was cached from the failed attempt
      const entries = await page.evaluate(async () => {
        const name = (await caches.keys()).find((n) => n.startsWith('resumeforge-compiler-'));
        return name ? (await (await caches.open(name)).keys()).length : 0;
      });
      expect(entries).toBe(0);

      // Fix the asset and retry from the UI
      tampered.clear();
      await retry.click();
      await expect(indicator).toHaveAttribute('data-offline-ready', 'true', { timeout: 180_000 });
      await expect(indicator).toContainText('Offline ready');
    } finally {
      server.close();
    }
  });
});
