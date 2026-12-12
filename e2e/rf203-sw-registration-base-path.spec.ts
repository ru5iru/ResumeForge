import { expect, test } from '@playwright/test';
import {
  buildProductionBundle,
  removeProductionBundle,
  serveProductionBundle,
} from './helpers/productionServer';

test.describe('RF-203: service worker registration under the base path', () => {
  test.describe.configure({ mode: 'serial' });

  let distDir = '';

  test.beforeAll(() => {
    test.setTimeout(180_000);
    distDir = buildProductionBundle();
  });

  test.afterAll(() => {
    removeProductionBundle(distDir);
  });

  for (const prefix of ['/ResumeForge/', '/']) {
    test(`production build served from ${prefix} registers sw.js with a scope inside that path`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const { server, origin } = await serveProductionBundle(distDir, prefix);
      try {
        await page.goto(`${origin}${prefix}`);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

        const registration = await page.evaluate(async () => {
          const ready = await navigator.serviceWorker.ready;
          return {
            scope: ready.scope,
            scriptURL: (ready.active ?? ready.installing ?? ready.waiting)?.scriptURL ?? '',
          };
        });
        expect(registration.scope).toBe(`${origin}${prefix}`);
        expect(registration.scriptURL).toBe(`${origin}${prefix}sw.js`);

        // The worker installed its shell precache under that same base path
        const cachedUrls = await page.evaluate(async () => {
          const names = (await caches.keys()).filter((n) => n.startsWith('resumeforge-shell-'));
          const urls: string[] = [];
          for (const name of names) {
            const cache = await caches.open(name);
            for (const request of await cache.keys()) urls.push(new URL(request.url).pathname);
          }
          return urls;
        });
        expect(cachedUrls).toContain(`${prefix}index.html`);
        expect(cachedUrls).toContain(`${prefix}manifest.webmanifest`);

        if (prefix !== '/') {
          // Negative path: no registration leaked to the origin root
          const rootRegistration = await page.evaluate(async () => {
            const found = await navigator.serviceWorker.getRegistration('/');
            return found ? found.scope : null;
          });
          expect(rootRegistration).toBeNull();
        }
      } finally {
        server.close();
      }
    });
  }
});
