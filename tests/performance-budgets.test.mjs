import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const BUDGETS_PATH = path.join(REPO_ROOT, 'docs', 'PERFORMANCE_BUDGETS.json');
const DIST_DIR = path.join(REPO_ROOT, 'dist');
const PUBLIC_ICONS_DIR = path.join(REPO_ROOT, 'public', 'icons');

test('performance budgets config is valid and public/dist asset sizes stay within agreed budgets', () => {
  assert.equal(fs.existsSync(BUDGETS_PATH), true, 'docs/PERFORMANCE_BUDGETS.json must exist');
  const config = JSON.parse(fs.readFileSync(BUDGETS_PATH, 'utf8'));
  assert.equal(config.schemaVersion, 1);

  const { budgets } = config;
  assert.ok(budgets.maxIndexHtmlBytes > 0);
  assert.ok(budgets.maxJsGzipBytes > 0);
  assert.ok(budgets.maxEntryJsBytes > 0);
  assert.ok(budgets.maxCssGzipBytes > 0);
  assert.ok(budgets.maxPwaIconsTotalBytes > 0);
  assert.ok(budgets.maxTemplatePreviewsTotalBytes > 0);
  assert.ok(budgets.maxColdShellLoadMs > 0);
  assert.ok(budgets.maxWarmCompileMs > 0);
  assert.ok(budgets.maxJsHeapUsedMb > 0);

  // Verify local PWA icons total size
  let iconsBytes = 0;
  for (const name of fs.readdirSync(PUBLIC_ICONS_DIR)) {
    iconsBytes += fs.statSync(path.join(PUBLIC_ICONS_DIR, name)).size;
  }
  assert.ok(
    iconsBytes <= budgets.maxPwaIconsTotalBytes,
    `PWA icons total ${iconsBytes} bytes exceeds budget ${budgets.maxPwaIconsTotalBytes}`,
  );

  // Template thumbnails (RF-211): committed PNGs generated from real compiled PDFs
  const previewsDir = path.join(REPO_ROOT, 'public', 'template-previews');
  let previewBytes = 0;
  for (const name of fs.readdirSync(previewsDir)) {
    previewBytes += fs.statSync(path.join(previewsDir, name)).size;
  }
  assert.ok(
    previewBytes <= budgets.maxTemplatePreviewsTotalBytes,
    `Template previews total ${previewBytes} bytes exceeds budget ${budgets.maxTemplatePreviewsTotalBytes}`,
  );

  // When production dist/ is present, enforce exact index.html, JS gzip, and CSS gzip budgets
  const distIndexPath = path.join(DIST_DIR, 'index.html');
  const distAssetsDir = path.join(DIST_DIR, 'assets');
  if (fs.existsSync(distIndexPath) && fs.existsSync(distAssetsDir)) {
    const indexBytes = fs.statSync(distIndexPath).size;
    assert.ok(
      indexBytes <= budgets.maxIndexHtmlBytes,
      `dist/index.html (${indexBytes} B) exceeds budget ${budgets.maxIndexHtmlBytes} B`,
    );

    // RF-213: the script that loads first must stay small; heavy modules load on demand.
    const indexHtml = fs.readFileSync(distIndexPath, 'utf8');
    const entryMatch = indexHtml.match(/<script[^>]*src="\.\/(assets\/[^"]+\.js)"/);
    assert.ok(entryMatch, 'dist/index.html must reference an entry script');
    const entryBytes = fs.statSync(path.join(DIST_DIR, entryMatch[1])).size;
    assert.ok(
      entryBytes <= budgets.maxEntryJsBytes,
      `Entry script ${entryMatch[1]} (${entryBytes} B) exceeds budget ${budgets.maxEntryJsBytes} B`,
    );
    assert.ok(
      !/modulepreload[^>]*(pdf|LatexCodeEditor|EditorPage)/.test(indexHtml),
      'PDF.js, CodeMirror and the editor page must not be preloaded by index.html',
    );

    let jsGzipBytes = 0;
    let cssGzipBytes = 0;
    for (const file of fs.readdirSync(distAssetsDir)) {
      const content = fs.readFileSync(path.join(distAssetsDir, file));
      const gz = zlib.gzipSync(content).byteLength;
      if (file.endsWith('.js')) jsGzipBytes += gz;
      if (file.endsWith('.css')) cssGzipBytes += gz;
    }

    assert.ok(
      jsGzipBytes <= budgets.maxJsGzipBytes,
      `Total dist JS gzip (${jsGzipBytes} B) exceeds budget ${budgets.maxJsGzipBytes} B`,
    );
    assert.ok(
      cssGzipBytes <= budgets.maxCssGzipBytes,
      `Total dist CSS gzip (${cssGzipBytes} B) exceeds budget ${budgets.maxCssGzipBytes} B`,
    );
  }
});
