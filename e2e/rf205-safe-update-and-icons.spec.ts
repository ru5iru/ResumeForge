import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  buildProductionBundle,
  removeProductionBundle,
  serveProductionBundle,
} from './helpers/productionServer';

const PREFIX = '/ResumeForge/';
const BANNER = '[data-slot="app-update-banner"]';

/** Publishes "version 2" over the served directory: a new worker build id and a marked index.html. */
function deployNewVersion(liveDir: string): void {
  const swPath = join(liveDir, 'sw.js');
  const sw = readFileSync(swPath, 'utf8').replace(
    /const BUILD_ID = '[a-f0-9]{16}'/,
    "const BUILD_ID = 'ffffffffffffffff'",
  );
  writeFileSync(swPath, sw);
  const indexPath = join(liveDir, 'index.html');
  const html = readFileSync(indexPath, 'utf8').replace(
    '</head>',
    '<meta name="rf-build" content="v2" /></head>',
  );
  writeFileSync(indexPath, html);
}

async function waitForControl(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, {
    timeout: 60_000,
  });
}

/** Same trigger the app uses when a tab becomes visible again. */
async function triggerUpdateCheck(page: Page): Promise<void> {
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test.describe('RF-205: safe updates and install icons', () => {
  test.describe.configure({ mode: 'serial' });

  let builtDir = '';

  test.beforeAll(() => {
    test.setTimeout(180_000);
    builtDir = buildProductionBundle();
  });

  test.afterAll(() => {
    removeProductionBundle(builtDir);
  });

  async function openEditorWithUnsavedName(page: Page, origin: string): Promise<void> {
    await page.goto(`${origin}${PREFIX}#/create`);
    await waitForControl(page);
    await page.locator('#create-resume-title').fill('RF-205 Update Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    await page.getByLabel('Full name', { exact: true }).fill('Typed Before Update');
  }

  test('offers the update without interrupting editing and keeps the page when postponed', async ({
    page,
  }) => {
    const liveDir = mkdtempSync(join(tmpdir(), 'rf205-live-'));
    cpSync(builtDir, liveDir, { recursive: true });
    const { server, origin } = await serveProductionBundle(liveDir, PREFIX);
    try {
      await openEditorWithUnsavedName(page, origin);
      await expect(page.locator(BANNER)).toHaveCount(0);

      deployNewVersion(liveDir);
      await triggerUpdateCheck(page);

      const banner = page.locator(BANNER);
      await expect(banner).toBeVisible({ timeout: 30_000 });
      await expect(banner).toContainText('A new version of ResumeForge is ready.');
      // Nothing reloaded by itself and the input is untouched
      await expect(page.getByLabel('Full name', { exact: true })).toHaveValue(
        'Typed Before Update',
      );
      await expect(page.locator('meta[name="rf-build"]')).toHaveCount(0);

      // Editing still works while the banner is shown
      await page.getByLabel('Full name', { exact: true }).fill('Still Editing');
      await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Still Editing');

      await page.getByRole('button', { name: 'Later' }).click();
      await expect(banner).toHaveCount(0);
      await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Still Editing');
    } finally {
      server.close();
    }
  });

  test('Update now saves the pending edit, switches to the new build and drops the old cache', async ({
    page,
  }) => {
    const liveDir = mkdtempSync(join(tmpdir(), 'rf205-live-'));
    cpSync(builtDir, liveDir, { recursive: true });
    const { server, origin } = await serveProductionBundle(liveDir, PREFIX);
    try {
      await openEditorWithUnsavedName(page, origin);
      deployNewVersion(liveDir);
      await triggerUpdateCheck(page);
      await expect(page.locator(BANNER)).toBeVisible({ timeout: 30_000 });

      await page.getByRole('button', { name: 'Update now' }).click();
      await expect(page.locator('meta[name="rf-build"]')).toHaveAttribute('content', 'v2', {
        timeout: 30_000,
      });

      // The edit typed right before clicking survived the reload
      await expect(page.getByLabel('Full name', { exact: true })).toHaveValue(
        'Typed Before Update',
      );

      const caches = await page.evaluate(async () =>
        (await window.caches.keys()).filter((k) => k.startsWith('resumeforge-shell-')),
      );
      expect(caches).toEqual(['resumeforge-shell-ffffffffffffffff']);
      await expect(page.locator(BANNER)).toHaveCount(0);
    } finally {
      server.close();
    }
  });

  test('does not show an update banner on the very first visit', async ({ page }) => {
    const { server, origin } = await serveProductionBundle(builtDir, PREFIX);
    try {
      await page.goto(`${origin}${PREFIX}`);
      await waitForControl(page);
      await triggerUpdateCheck(page);
      await page.waitForTimeout(1_000);
      await expect(page.locator(BANNER)).toHaveCount(0);
    } finally {
      server.close();
    }
  });

  test('manifest and page declare real PNG install icons and an Apple touch icon', async ({
    page,
    request,
  }) => {
    const { server, origin } = await serveProductionBundle(builtDir, PREFIX);
    try {
      await page.goto(`${origin}${PREFIX}`);
      const apple = page.locator('link[rel="apple-touch-icon"]');
      await expect(apple).toHaveCount(1);
      const appleHref = await apple.getAttribute('href');
      expect(appleHref).toBeTruthy();

      const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
      const manifest = await (await request.get(new URL(manifestHref!, page.url()).href)).json();
      const icons = manifest.icons as {
        src: string;
        sizes: string;
        type: string;
        purpose: string;
      }[];

      const wanted = [
        { sizes: '192x192', purpose: 'any' },
        { sizes: '512x512', purpose: 'any' },
        { sizes: '512x512', purpose: 'maskable' },
      ];
      for (const want of wanted) {
        const icon = icons.find(
          (i) => i.type === 'image/png' && i.sizes === want.sizes && i.purpose === want.purpose,
        );
        expect(icon, `${want.sizes} ${want.purpose} PNG icon`).toBeTruthy();
        const response = await request.get(
          new URL(icon!.src, new URL(manifestHref!, page.url())).href,
        );
        expect(response.status()).toBe(200);
        const body = await response.body();
        expect([...body.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
        const width = body.readUInt32BE(16);
        expect(`${width}x${body.readUInt32BE(20)}`).toBe(want.sizes);
      }

      const appleResponse = await request.get(new URL(appleHref!, page.url()).href);
      expect(appleResponse.status()).toBe(200);
      const appleBody = await appleResponse.body();
      expect(`${appleBody.readUInt32BE(16)}x${appleBody.readUInt32BE(20)}`).toBe('180x180');
    } finally {
      server.close();
    }
  });
});
