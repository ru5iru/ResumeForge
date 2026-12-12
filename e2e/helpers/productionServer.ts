import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';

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

/** Builds the production bundle into a temporary directory (the dev server never registers the worker). */
export function buildProductionBundle(): string {
  const distDir = mkdtempSync(join(tmpdir(), 'rf-prod-dist-'));
  execFileSync(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'build', '--outDir', distDir, '--emptyOutDir'],
    { stdio: 'pipe' },
  );
  return distDir;
}

export function removeProductionBundle(distDir: string): void {
  if (distDir) rmSync(distDir, { recursive: true, force: true });
}

/**
 * Serves `distDir` under `prefix` (for example `/ResumeForge/`) on a free 127.0.0.1 port.
 * Paths listed in `tampered` (relative to the prefix) are answered with corrupted bytes, so
 * tests can exercise integrity failures at the real network layer without touching the worker.
 */
export function serveProductionBundle(
  distDir: string,
  prefix: string,
  tampered: ReadonlySet<string> = new Set(),
): Promise<{ server: Server; origin: string }> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (!url.pathname.startsWith(prefix)) {
      res.writeHead(404).end('outside base path');
      return;
    }
    const relative = decodeURIComponent(url.pathname.slice(prefix.length)) || 'index.html';
    if (tampered.has(relative)) {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end('tampered-bytes');
      return;
    }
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
