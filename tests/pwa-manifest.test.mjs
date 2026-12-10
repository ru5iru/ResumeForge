import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(REPO_ROOT, 'public');
const MANIFEST_PATH = path.join(PUBLIC_DIR, 'manifest.webmanifest');
const INDEX_HTML_PATH = path.join(REPO_ROOT, 'index.html');

const EXTERNAL_URL_PATTERN = /(?:https?:)?\/\//i;

test('PWA manifest validates installable metadata and references only existing local icons', () => {
  assert.equal(fs.existsSync(MANIFEST_PATH), true, 'public/manifest.webmanifest must exist');
  const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
  assert.equal(EXTERNAL_URL_PATTERN.test(raw), false, 'manifest must not contain external URLs');

  const manifest = JSON.parse(raw);
  assert.equal(manifest.name, 'ResumeForge');
  assert.equal(manifest.short_name, 'ResumeForge');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

  for (const icon of manifest.icons) {
    assert.equal(EXTERNAL_URL_PATTERN.test(icon.src), false, `Icon src must be local: ${icon.src}`);
    const relativePath = icon.src.replace(/^\.\//, '');
    const resolved = path.join(PUBLIC_DIR, relativePath);
    assert.equal(fs.existsSync(resolved), true, `Local icon must exist: ${relativePath}`);
    const svgContent = fs.readFileSync(resolved, 'utf8');
    assert.equal(
      /https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(svgContent),
      false,
      `Icon SVG must not reference external resources: ${relativePath}`,
    );
  }

  const indexHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  assert.match(indexHtml, /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest"/);
  assert.match(indexHtml, /<meta\s+name="theme-color"/);
});
