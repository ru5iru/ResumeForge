import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

// RF-322: muted and secondary text sit on cards, hover washes and active rows, so each must reach
// WCAG AA (4.5:1) on every surface token in the light, system-dark and explicit-dark blocks.
const css = fs.readFileSync(
  path.join(import.meta.dirname, '..', 'src', 'styles', 'tokens.css'),
  'utf8',
);

function values(token) {
  return [...css.matchAll(new RegExp(`--rf-${token}:\\s*(#[0-9a-fA-F]{6})`, 'g'))].map((m) => m[1]);
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES = ['light', 'dark (system)', 'dark (explicit)'];
const SURFACES = ['surface', 'surface-muted', 'surface-active', 'hover', 'bg-wash'];

for (const textToken of ['text-muted', 'text-secondary']) {
  test(`${textToken} reaches 4.5:1 on every surface in every theme block`, () => {
    const text = values(textToken);
    assert.equal(text.length, 3, `${textToken} must be declared in three theme blocks`);
    for (const surface of SURFACES) {
      const backgrounds = values(surface);
      assert.equal(backgrounds.length, 3, `${surface} must be declared in three theme blocks`);
      THEMES.forEach((theme, i) => {
        const ratio = contrast(text[i], backgrounds[i]);
        assert.ok(
          ratio >= 4.5,
          `${theme}: ${textToken} ${text[i]} on ${surface} ${backgrounds[i]} is ${ratio.toFixed(2)}:1`,
        );
      });
    }
  });
}
