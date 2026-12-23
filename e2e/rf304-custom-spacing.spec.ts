import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function openDesign(page: Page, title: string) {
  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  await page.getByRole('tab', { name: 'Design' }).click();
  const formatting = page.locator('[data-slot="formatting-settings-form"]');
  await expect(formatting).toBeVisible();
  return formatting;
}

test.describe('RF-304: custom spacing', () => {
  test('sets, saves, persists, shows in the LaTeX source and resets custom spacing', async ({
    page,
  }) => {
    const formatting = await openDesign(page, 'Custom Spacing Resume');
    const customizer = formatting.locator('[data-slot="spacing-customizer"]');
    await expect(customizer).toContainText('preset: normal');

    await customizer.locator('summary').click();
    await customizer.getByRole('spinbutton', { name: 'Space between sections (pt)' }).fill('14');
    await customizer.getByRole('spinbutton', { name: 'Line height' }).fill('1.2');
    await expect(customizer).toContainText('2 custom');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();

    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    const reloaded = page.locator('[data-slot="spacing-customizer"]');
    await expect(reloaded).toContainText('2 custom');
    await expect(
      reloaded.getByRole('spinbutton', { name: 'Space between sections (pt)' }),
    ).toHaveValue('14');
    await expect(reloaded.getByRole('spinbutton', { name: 'Line height' })).toHaveValue('1.2');

    // The generated LaTeX uses the values.
    await page.getByRole('tab', { name: 'Content' }).click();
    const source = page.locator('[data-slot="latex-source-view"], .cm-content').first();
    await expect(source).toContainText('\\linespread{1.2}');

    // Per-control reset, then reset all.
    await page.getByRole('tab', { name: 'Design' }).click();
    await reloaded.getByRole('button', { name: 'Reset Line height to preset' }).click();
    await expect(reloaded).toContainText('1 custom');
    await reloaded.getByRole('button', { name: 'Reset all spacing to preset' }).click();
    await expect(reloaded).toContainText('preset: normal');
    await page
      .locator('[data-slot="formatting-settings-form"]')
      .getByRole('button', { name: 'Save formatting' })
      .click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();
    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    await expect(page.locator('[data-slot="spacing-customizer"]')).toContainText('preset: normal');
  });

  test('validates each control and clears custom values when a preset is chosen', async ({
    page,
  }) => {
    const formatting = await openDesign(page, 'Spacing Validation');
    const customizer = formatting.locator('[data-slot="spacing-customizer"]');
    await customizer.locator('summary').click();
    await customizer.getByRole('spinbutton', { name: 'Bullet gap (pt)' }).fill('9');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(customizer.getByRole('alert')).toBeVisible();
    await expect(customizer.getByRole('spinbutton', { name: 'Bullet gap (pt)' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await customizer.getByRole('spinbutton', { name: 'Bullet gap (pt)' }).fill('2');
    await formatting.getByLabel('Spacing', { exact: true }).selectOption('relaxed');
    await expect(customizer).toContainText('preset: relaxed');
    await expect(formatting.locator('[data-slot="spacing-preset-notice"]')).toContainText(
      'Custom spacing cleared',
    );
    await expect(customizer.getByRole('spinbutton', { name: 'Bullet gap (pt)' })).toHaveValue('');
  });

  test('is keyboard operable, has no axe violations in either theme and no overflow at 390 px', async ({
    page,
  }) => {
    const formatting = await openDesign(page, 'Spacing Accessibility');
    const customizer = formatting.locator('[data-slot="spacing-customizer"]');
    await customizer.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(customizer.getByRole('spinbutton', { name: 'Line height' })).toBeVisible();
    await customizer.getByRole('spinbutton', { name: 'Line height' }).focus();
    await page.keyboard.type('1.3');
    await expect(customizer.getByRole('spinbutton', { name: 'Line height' })).toHaveValue('1.3');

    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('RF-304: compiled output', () => {
  for (const template of ['classic', 'compact'] as const) {
    test(`${template}: a sample resume compiles with extreme custom spacing and the page changes`, async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await page.goto('/#/');
      await page.getByRole('button', { name: 'Try a sample resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      await page
        .locator('[data-slot="inline-template-selector"]')
        .locator(`[data-template-option="${template}"]`)
        .click();

      await page.getByRole('button', { name: 'Compile PDF' }).click();
      const canvas = page.locator('canvas[data-slot="pdf-page-canvas"]');
      await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 120_000 });
      const before = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png'));

      await page.getByRole('tab', { name: 'Design' }).click();
      const formatting = page.locator('[data-slot="formatting-settings-form"]');
      const customizer = formatting.locator('[data-slot="spacing-customizer"]');
      await customizer.locator('summary').click();
      const maxFor =
        template === 'compact' ? { section: '16', entry: '12' } : { section: '28', entry: '20' };
      await customizer.getByRole('spinbutton', { name: 'Line height' }).fill('1.1');
      await customizer.getByRole('spinbutton', { name: 'Paragraph gap (pt)' }).fill('8');
      await customizer
        .getByRole('spinbutton', { name: 'Space between sections (pt)' })
        .fill(maxFor.section);
      await customizer
        .getByRole('spinbutton', { name: 'Space between entries (pt)' })
        .fill(maxFor.entry);
      await customizer.getByRole('spinbutton', { name: 'Bullet gap (pt)' }).fill('3');
      await formatting.getByRole('button', { name: 'Save formatting' }).click();
      await expect(formatting.getByRole('alert')).toHaveCount(0);

      await page.getByRole('tab', { name: 'Content' }).click();
      await expect(page.getByText(/Preview up to date/i)).toBeVisible({ timeout: 120_000 });
      await expect
        .poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png')), {
          timeout: 60_000,
        })
        .not.toBe(before);
      await expect(page.getByText(/compil(e|ation) (failed|error)/i)).toHaveCount(0);
    });
  }
});
