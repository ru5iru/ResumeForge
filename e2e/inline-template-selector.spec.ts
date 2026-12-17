import { expect, test } from '@playwright/test';

test.describe('Editor Inline Template Switcher', () => {
  test('switches templates live inside the editor, auto-compiles distinct PDFs, and guards custom source mode', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/#/create');
    await page.getByLabel(/Resume title/i).fill('Inline Template Demo');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/[0-9a-f-]+$/i);

    // Populate Contact so the PDF has visible content
    await page.getByLabel('Full name').fill('Alex Rivera');
    await page.getByLabel('Email').fill('alex.rivera@example.invalid');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    const switcher = page.locator('[data-slot="inline-template-selector"]');
    await expect(switcher).toBeVisible();
    await expect(switcher.locator('[data-template-option="classic"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Click Classic to trigger initial compile, then switch to Modern directly in the editor
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const canvas = page.locator('canvas[data-slot="pdf-page-canvas"]');
    await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 90_000 });
    const classicDataUrl = await canvas.evaluate((el: HTMLCanvasElement) =>
      el.toDataURL('image/png'),
    );

    // Switch directly to Modern inside the editor (no page navigation, auto-recompiles!)
    await switcher.locator('[data-template-option="modern"]').click();
    await expect(switcher.locator('[data-template-option="modern"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText(/Generated mode · modern template/i)).toBeVisible();
    await expect(page.getByText(/Preview up to date/i)).toBeVisible({ timeout: 45_000 });
    await expect
      .poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png')), {
        timeout: 45_000,
      })
      .not.toEqual(classicDataUrl);

    // Switch to Professional and verify live update
    await switcher.locator('[data-template-option="professional"]').click();
    await expect(switcher.locator('[data-template-option="professional"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText(/Generated mode · professional template/i)).toBeVisible();

    // Negative path: Custom LaTeX mode blocks silent overwrite when clicking another template
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    await expect(switcher.locator('[data-slot="inline-template-custom-note"]')).toBeVisible();

    await switcher.locator('[data-template-option="academic"]').click();
    await expect(switcher.locator('[data-slot="inline-template-warning"]')).toBeVisible();
    // Active template remains professional (custom source not overwritten)
    await expect(switcher.locator('[data-template-option="professional"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
