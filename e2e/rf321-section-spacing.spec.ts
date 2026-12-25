import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function openSampleDesign(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  await page.getByRole('tab', { name: 'Design' }).click();
  const formatting = page.locator('[data-slot="formatting-settings-form"]');
  await expect(formatting).toBeVisible();
  return formatting;
}

test.describe('RF-321: section spacing and heading gap', () => {
  test('sets per-section and heading gaps, persists, and resets per control and all', async ({
    page,
  }) => {
    const formatting = await openSampleDesign(page);
    const global = formatting.locator('[data-slot="spacing-customizer"]');
    await global.locator('summary').click();
    await global.getByRole('spinbutton', { name: 'Extra space below headings (pt)' }).fill('4');

    const section = formatting.locator('[data-slot="section-spacing-customizer"]');
    await section.locator('summary').click();
    await expect(section).toContainText('same for all');
    const group = section.locator('[data-slot="section-spacing-group"][data-section="experience"]');
    await group.getByRole('spinbutton', { name: 'Experience: Space above (pt)' }).fill('20');
    await group
      .getByRole('spinbutton', { name: 'Experience: Space between entries (pt)' })
      .fill('9');
    await expect(section).toContainText('2 custom');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();

    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    const reloaded = page.locator('[data-slot="section-spacing-customizer"]');
    await expect(reloaded).toContainText('2 custom');
    const reGroup = reloaded.locator('[data-section="experience"]');
    await expect(
      reGroup.getByRole('spinbutton', { name: 'Experience: Space above (pt)' }),
    ).toHaveValue('20');

    await reGroup
      .getByRole('button', { name: 'Reset Experience: Space above (pt) to the document value' })
      .click();
    await expect(reloaded).toContainText('1 custom');
    await reloaded.getByRole('button', { name: 'Reset all section spacing' }).click();
    await expect(reloaded).toContainText('same for all');
    const form = page.locator('[data-slot="formatting-settings-form"]');
    await form.getByRole('button', { name: 'Save formatting' }).click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();
    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    await expect(page.locator('[data-slot="section-spacing-customizer"]')).toContainText(
      'same for all',
    );
  });

  test('validates range, is keyboard operable, accessible in both themes, no overflow at 390 px', async ({
    page,
  }) => {
    const formatting = await openSampleDesign(page);
    const section = formatting.locator('[data-slot="section-spacing-customizer"]');
    await section.locator('summary').focus();
    await page.keyboard.press('Enter');
    const input = section.getByRole('spinbutton', { name: 'Experience: Space above (pt)' });
    await input.focus();
    await page.keyboard.type('99');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await input.fill('12');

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

test.describe('RF-321: compiled output', () => {
  for (const template of ['classic', 'executive', 'europassStyle'] as const) {
    test(`${template}: extreme section and heading gaps compile and change the page`, async ({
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
      const global = formatting.locator('[data-slot="spacing-customizer"]');
      await global.locator('summary').click();
      await global.getByRole('spinbutton', { name: 'Extra space below headings (pt)' }).fill('12');
      const section = formatting.locator('[data-slot="section-spacing-customizer"]');
      await section.locator('summary').click();
      const group = section.locator('[data-section="experience"]');
      await group.getByRole('spinbutton', { name: 'Experience: Space above (pt)' }).fill('40');
      await group
        .getByRole('spinbutton', { name: 'Experience: Space between entries (pt)' })
        .fill('20');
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
