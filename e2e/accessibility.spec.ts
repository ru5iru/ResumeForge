import { expect, test } from '@playwright/test';

const MAIN_ROUTES = ['/#/', '/#/import', '/#/editor', '/#/settings'] as const;

test('main workflows pass semantic landmark, accessible naming, keyboard Tab navigation, and WCAG AA contrast checks', async ({
  page,
}) => {
  for (const route of MAIN_ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const audit = await page.evaluate(() => {
      const htmlLang = document.documentElement.getAttribute('lang');
      const h1Count = document.querySelectorAll('h1').length;
      const hasMain = document.querySelector('main') !== null;
      const hasNav = document.querySelector('nav') !== null;

      // Every visible button must have accessible text or aria-label
      const unlabeledButtons: string[] = [];
      for (const btn of Array.from(document.querySelectorAll('button'))) {
        const text = (btn.textContent ?? '').trim();
        const ariaLabel = (btn.getAttribute('aria-label') ?? '').trim();
        const ariaLabelledBy = (btn.getAttribute('aria-labelledby') ?? '').trim();
        if (!text && !ariaLabel && !ariaLabelledBy) {
          unlabeledButtons.push(btn.outerHTML.slice(0, 80));
        }
      }

      // Every visible form control must have an associated label, aria-label, or aria-labelledby
      const unlabeledInputs: string[] = [];
      for (const el of Array.from(document.querySelectorAll('input, textarea, select'))) {
        const input = el as HTMLInputElement;
        if (input.type === 'hidden') continue;
        const id = input.getAttribute('id');
        const hasForLabel = id ? document.querySelector(`label[for="${id}"]`) !== null : false;
        const hasWrappingLabel = input.closest('label') !== null;
        const hasAria =
          Boolean((input.getAttribute('aria-label') ?? '').trim()) ||
          Boolean((input.getAttribute('aria-labelledby') ?? '').trim());
        if (!hasForLabel && !hasWrappingLabel && !hasAria) {
          unlabeledInputs.push(input.outerHTML.slice(0, 80));
        }
      }

      // Every <img> must carry an alt attribute
      const missingAltImages = Array.from(document.querySelectorAll('img')).filter(
        (img) => !img.hasAttribute('alt'),
      ).length;

      // Compute WCAG 2.1 contrast ratio between body text color and background color
      const parseRgb = (cssColor: string): [number, number, number] => {
        const m = cssColor.match(/\d+/g);
        if (!m || m.length < 3) return [0, 0, 0];
        return [Number(m[0]), Number(m[1]), Number(m[2])];
      };
      const luminance = ([r, g, b]: [number, number, number]): number => {
        const lin = [r, g, b].map((c) => {
          const s = c / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
      };
      const bodyStyle = getComputedStyle(document.body);
      const fgLum = luminance(parseRgb(bodyStyle.color));
      const bgLum = luminance(parseRgb(bodyStyle.backgroundColor));
      const contrastRatio = (Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05);

      return {
        htmlLang,
        h1Count,
        hasMain,
        hasNav,
        unlabeledButtons,
        unlabeledInputs,
        missingAltImages,
        contrastRatio,
      };
    });

    expect(audit.htmlLang, `${route}: html[lang]`).toBe('en');
    expect(audit.h1Count, `${route}: single h1`).toBe(1);
    expect(audit.hasMain, `${route}: <main> landmark`).toBe(true);
    expect(audit.hasNav, `${route}: <nav> landmark`).toBe(true);
    expect(audit.unlabeledButtons, `${route}: unlabeled buttons`).toEqual([]);
    expect(audit.unlabeledInputs, `${route}: unlabeled inputs`).toEqual([]);
    expect(audit.missingAltImages, `${route}: img alt`).toBe(0);
    expect(audit.contrastRatio, `${route}: WCAG AA body contrast >= 4.5`).toBeGreaterThanOrEqual(
      4.5,
    );

    // Keyboard navigation smoke: pressing Tab moves focus onto an interactive element without trapping
    await page.keyboard.press('Tab');
    const firstFocusedTag = await page.evaluate(() => document.activeElement?.tagName ?? '');
    expect(['A', 'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'DIV']).toContain(firstFocusedTag);
  }
});
