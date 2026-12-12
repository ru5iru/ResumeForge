import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { expect, test } from '@playwright/test';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

let distDir = '';

function serve(prefix: string): Promise<{ server: Server; origin: string }> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (!url.pathname.startsWith(prefix)) {
      res.writeHead(404).end('outside base path');
      return;
    }
    const relative = decodeURIComponent(url.pathname.slice(prefix.length)) || 'index.html';
    const target = normalize(
      join(distDir, relative.endsWith('/') ? `${relative}index.html` : relative),
    );
    if (!target.startsWith(distDir + sep) || !existsSync(target) || !statSync(target).isFile()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': CONTENT_TYPES[extname(target)] ?? 'application/octet-stream',
    });
    createReadStream(target).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

test.describe('RF-203: service worker registration under the base path', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(() => {
    test.setTimeout(180_000);
    distDir = mkdtempSync(join(tmpdir(), 'rf203-dist-'));
    execFileSync(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'build', '--outDir', distDir, '--emptyOutDir'],
      { stdio: 'pipe' },
    );
  });

  test.afterAll(() => {
    if (distDir) rmSync(distDir, { recursive: true, force: true });
  });

  for (const prefix of ['/ResumeForge/', '/']) {
    test(`production build served from ${prefix} registers sw.js with a scope inside that path`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const { server, origin } = await serve(prefix);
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
