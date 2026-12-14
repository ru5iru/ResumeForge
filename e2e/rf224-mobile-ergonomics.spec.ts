import { expect, test } from '@playwright/test';

test.describe('RF-224: Mobile ergonomics on 390 px phone viewport', () => {
  test('enforces >= 44 px touch targets, >= 16 px input font size, wrapped section tabs with zero sideways scroll, and one-tap sticky Preview shortcut', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // Create a resume and open editor
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Mobile Ergonomics Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // 1. No horizontal overflow on 390 px screen
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // 2. Every visible button and tab inside <main> is at least 44 px tall
    const smallButtons = await page.evaluate(() => {
      const results: Array<{ text: string; height: number }> = [];
      const controls = document.querySelectorAll<HTMLElement>(
        'main button, main [role="tab"], main a.rf-interactive',
      );
      for (const el of controls) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.height < 44) {
          results.push({
            text: (el.textContent ?? '').trim().slice(0, 40),
            height: Math.round(rect.height),
          });
        }
      }
      return results;
    });
    expect(smallButtons).toEqual([]);

    // 3. Every visible text input inside <main> has font-size >= 16 px (no iOS zoom on focus)
    const smallInputs = await page.evaluate(() => {
      const results: Array<{ name: string; fontSize: number }> = [];
      const fields = document.querySelectorAll<HTMLElement>(
        'main input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), main textarea, main select',
      );
      for (const el of fields) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const size = parseFloat(window.getComputedStyle(el).fontSize);
        if (size < 16) {
          results.push({ name: el.getAttribute('name') ?? el.id, fontSize: size });
        }
      }
      return results;
    });
    expect(smallInputs).toEqual([]);

    // 4. Sticky Preview shortcut is visible and jumps straight to the Preview tab in one tap
    const shortcut = page.locator('[data-slot="mobile-preview-shortcut"]');
    await expect(shortcut).toBeVisible();
    await shortcut.click();

    await expect(page.getByRole('tab', { name: 'Preview' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('button', { name: 'Compile PDF' })).toBeVisible();
  });
});
