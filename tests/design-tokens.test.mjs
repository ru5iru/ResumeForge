import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rootUrl = new URL('../', import.meta.url);
const read = (relativePath) => readFileSync(new URL(relativePath, rootUrl), 'utf8');

function parseHexToRgb(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  assert(match, `Invalid 6-digit hex color: ${hex}`);
  const value = match[1];
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = parseHexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foregroundHex, backgroundHex) {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractColorTokens(cssBlock) {
  const tokens = {};
  const regex = /(--rf-[a-z-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi;
  let match;
  while ((match = regex.exec(cssBlock)) !== null) {
    tokens[match[1]] = match[2].toLowerCase();
  }
  return tokens;
}

function getThemeBlocks(css) {
  const normalized = css.replace(/\r\n/g, '\n');
  const lightMatch = /:root,\s*\[data-theme=['"]light['"]\]\s*\{([^}]*)\}/.exec(normalized);
  const darkMediaMatch = /:root:not\(\[data-theme=['"]light['"]\]\)\s*\{([^}]*)\}/.exec(normalized);
  const darkExplicitMatch = /\[data-theme=['"]dark['"]\]\s*\{([^}]*)\}/.exec(normalized);

  assert(lightMatch?.[1], 'Missing light theme block in src/styles/tokens.css');
  assert(darkMediaMatch?.[1], 'Missing prefers-color-scheme dark block in src/styles/tokens.css');
  assert(
    darkExplicitMatch?.[1],
    'Missing explicit [data-theme="dark"] block in src/styles/tokens.css',
  );

  return {
    light: extractColorTokens(lightMatch[1]),
    darkMedia: extractColorTokens(darkMediaMatch[1]),
    darkExplicit: extractColorTokens(darkExplicitMatch[1]),
  };
}

const TEXT_PAIRS = [
  ['--rf-text', '--rf-bg'],
  ['--rf-text', '--rf-surface'],
  ['--rf-text', '--rf-surface-muted'],
  ['--rf-text-muted', '--rf-bg'],
  ['--rf-text-muted', '--rf-surface'],
  ['--rf-text-muted', '--rf-surface-muted'],
  ['--rf-accent-fg', '--rf-accent'],
  ['--rf-accent-fg', '--rf-accent-hover'],
  ['--rf-success', '--rf-success-bg'],
  ['--rf-success', '--rf-surface'],
  ['--rf-warning', '--rf-warning-bg'],
  ['--rf-warning', '--rf-surface'],
  ['--rf-danger', '--rf-danger-bg'],
  ['--rf-danger', '--rf-surface'],
  ['--rf-info', '--rf-info-bg'],
  ['--rf-info', '--rf-surface'],
];

const NON_TEXT_PAIRS = [
  ['--rf-focus-ring', '--rf-bg'],
  ['--rf-focus-ring', '--rf-surface'],
  ['--rf-border-strong', '--rf-bg'],
  ['--rf-border-strong', '--rf-surface'],
];

test('light and dark CSS design tokens are aligned and meet WCAG 2.1 AA contrast ratios', () => {
  const tokensCss = read('src/styles/tokens.css');
  const { light, darkMedia, darkExplicit } = getThemeBlocks(tokensCss);

  assert.deepEqual(
    darkMedia,
    darkExplicit,
    'prefers-color-scheme dark tokens must match explicit [data-theme="dark"] tokens',
  );

  for (const [themeName, tokens] of [
    ['light', light],
    ['dark', darkExplicit],
  ]) {
    for (const [fgName, bgName] of TEXT_PAIRS) {
      assert(tokens[fgName], `Missing ${themeName} token ${fgName}`);
      assert(tokens[bgName], `Missing ${themeName} token ${bgName}`);
      const ratio = contrastRatio(tokens[fgName], tokens[bgName]);
      assert(
        ratio >= 4.5,
        `${themeName} text contrast failed: ${fgName} (${tokens[fgName]}) on ${bgName} (${tokens[bgName]}) = ${ratio.toFixed(2)}:1 < 4.5:1`,
      );
    }

    for (const [fgName, bgName] of NON_TEXT_PAIRS) {
      assert(tokens[fgName], `Missing ${themeName} token ${fgName}`);
      assert(tokens[bgName], `Missing ${themeName} token ${bgName}`);
      const ratio = contrastRatio(tokens[fgName], tokens[bgName]);
      assert(
        ratio >= 3.0,
        `${themeName} non-text contrast failed: ${fgName} (${tokens[fgName]}) on ${bgName} (${tokens[bgName]}) = ${ratio.toFixed(2)}:1 < 3.0:1`,
      );
    }
  }
});

test('contrast verifier rejects low-contrast light and dark color pairs', () => {
  assert(contrastRatio('#94a3b8', '#ffffff') < 4.5, 'Low-contrast light pair must fail AA');
  assert(contrastRatio('#334155', '#0b1120') < 4.5, 'Low-contrast dark pair must fail AA');
});

test('Tailwind v4 configuration uses local tokens and makes zero external font requests', () => {
  const tokensCss = read('src/styles/tokens.css');
  const stylesCss = read('src/app/styles.css');
  const viteConfig = read('vite.config.ts');
  const indexHtml = read('index.html');

  assert(viteConfig.includes('@tailwindcss/vite'), 'vite.config.ts must load @tailwindcss/vite');
  assert(stylesCss.includes("@import 'tailwindcss';"), 'styles.css must import tailwindcss');
  assert(
    stylesCss.includes("@import '../styles/tokens.css';"),
    'styles.css must import local tokens.css',
  );
  assert(stylesCss.includes('@theme inline'), 'styles.css must map tokens in @theme inline');

  for (const [name, content] of [
    ['src/styles/tokens.css', tokensCss],
    ['src/app/styles.css', stylesCss],
    ['index.html', indexHtml],
  ]) {
    assert.doesNotMatch(content, /https?:\/\//i, `${name} must not contain external URLs`);
    assert.doesNotMatch(
      content,
      /fonts\.(googleapis|gstatic)/i,
      `${name} must not reference Google Fonts`,
    );
    assert.doesNotMatch(content, /@font-face/i, `${name} must not declare external @font-face`);
  }
});
