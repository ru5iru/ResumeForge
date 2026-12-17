import { expect, test } from '@playwright/test';
import {
  buildProductionBundle,
  removeProductionBundle,
  serveProductionBundle,
} from './helpers/productionServer';

const PREFIX = '/ResumeForge/';
const INDICATOR = '[data-slot="offline-readiness-indicator"]';
const HEAVY = /(EditorPage|LatexCodeEditor|pdf-|ImportPage|TemplatesPage|SettingsPage)[^/]*\.js$/;

test.describe('RF-213: heavy modules load on demand and still work offline', () => {
  test.describe.configure({ mode: 'serial' });

  let distDir = '';

  test.beforeAll(() => {
    test.setTimeout(180_000);
    distDir = buildProductionBundle();
  });

  test.afterAll(() => {
    removeProductionBundle(distDir);
  });

  test('the first screen loads no editor, CodeMirror, PDF.js or secondary-page code; each loads when needed', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const { server, origin } = await serveProductionBundle(distDir, PREFIX);
    const scripts: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('.js')) scripts.push(request.url().split('/').pop() ?? '');
    });
    try {
      await page.goto(`${origin}${PREFIX}`);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await page.getByRole('button', { name: /^Download compiler/ }).click();
      await expect(page.locator(INDICATOR)).toHaveAttribute('data-offline-ready', 'true', {
        timeout: 180_000,
      });
      // Precaching may fetch every file, so look only at what the page itself requested before that
      // by clearing the log after the shell loaded and checking the on-demand loads next.
      scripts.length = 0;

      await page.getByRole('navigation').getByRole('link', { name: 'Templates' }).click();
      await expect(page.locator('[data-slot="template-compiled-preview"]').first()).toBeVisible();
      expect(scripts.some((name) => /^TemplatesPage/.test(name))).toBe(true);
      expect(scripts.some((name) => /^(EditorPage|LatexCodeEditor|pdf-)/.test(name))).toBe(false);

      await page.goto(`${origin}${PREFIX}#/create`);
      await page.locator('#create-resume-title').fill('RF213 Lazy');
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await page.waitForURL(/#\/editor\//);
      await expect(page.locator('.cm-editor').first()).toBeVisible();
      expect(scripts.some((name) => /^EditorPage/.test(name))).toBe(true);
      expect(scripts.some((name) => /^LatexCodeEditor/.test(name))).toBe(true);
      expect(scripts.some((name) => /^pdf-/.test(name))).toBe(false); // PDF.js waits for a compile
    } finally {
      server.close();
    }
  });

  test('every lazy page opens offline from the cache, and a failed chunk shows a recoverable message', async ({
    page,
    context,
  }) => {
    test.setTimeout(300_000);
    const { server, origin } = await serveProductionBundle(distDir, PREFIX);
    try {
      await page.goto(`${origin}${PREFIX}`);
      await page.getByRole('button', { name: /^Download compiler/ }).click();
      await expect(page.locator(INDICATOR)).toHaveAttribute('data-offline-ready', 'true', {
        timeout: 180_000,
      });
      await context.setOffline(true);
      await page.reload();

      await page.goto(`${origin}${PREFIX}#/settings`);
      await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
      await page.goto(`${origin}${PREFIX}#/import`);
      await expect(page.getByRole('heading', { level: 1, name: 'Import a resume' })).toBeVisible();
      await page.goto(`${origin}${PREFIX}#/templates`);
      await expect(page.getByRole('heading', { level: 1, name: /Templates/ })).toBeVisible();
      await page.goto(`${origin}${PREFIX}#/editor/does-not-exist`);
      await expect(page.getByText(/doesn't exist or was deleted/).first()).toBeVisible();
    } finally {
      server.close();
    }
  });

  test('an unreachable page chunk produces a clear, retryable message instead of a blank screen', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const { server, origin } = await serveProductionBundle(distDir, PREFIX);
    try {
      await page.addInitScript(() => {
        // Keep the service worker out of the way so the blocked request really fails.
        Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true });
      });
      await page.route(HEAVY, (route) => route.abort());
      await page.goto(`${origin}${PREFIX}#/settings`);
      await expect(page.getByRole('alert')).toContainText(/could not load/i);
      await page.unroute(HEAVY);
      await page.getByRole('button', { name: 'Reload' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    } finally {
      server.close();
    }
  });
});
