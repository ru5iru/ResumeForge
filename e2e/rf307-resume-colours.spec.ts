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

test.describe('RF-307: page colours', () => {
  test('swatch and hex entry save, persist, reach the LaTeX source and clear again', async ({
    page,
  }) => {
    const formatting = await openDesign(page, 'Colour Resume');
    const customizer = formatting.locator('[data-slot="color-customizer"]');
    await expect(customizer).toContainText('default: black on white');
    await customizer.locator('summary').click();

    await customizer.getByRole('button', { name: /^Warm paper #FAF7F0 for background$/ }).click();
    await customizer.getByLabel('Text colour', { exact: true }).fill('#1b4332');
    await expect(customizer).toContainText('2 custom');
    await expect(customizer.locator('[data-slot="color-contrast"]')).toContainText('passes AA');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();

    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    const reloaded = page.locator('[data-slot="color-customizer"]');
    await expect(reloaded).toContainText('2 custom');
    await expect(reloaded.getByLabel('Background colour', { exact: true })).toHaveValue('#FAF7F0');
    await expect(reloaded.getByLabel('Text colour', { exact: true })).toHaveValue('#1B4332');

    await page.getByRole('tab', { name: 'Content' }).click();
    const source = page.locator('[data-slot="latex-source-view"], .cm-content').first();
    await expect(source).toContainText('\\pagecolor{rfbackground}');
    await expect(source).toContainText('\\definecolor{rftext}');

    await page.getByRole('tab', { name: 'Design' }).click();
    await reloaded.getByRole('button', { name: 'Clear colours' }).click();
    await expect(reloaded).toContainText('default: black on white');
    await page
      .locator('[data-slot="formatting-settings-form"]')
      .getByRole('button', { name: 'Save formatting' })
      .click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();
    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    await expect(page.locator('[data-slot="color-customizer"]')).toContainText(
      'default: black on white',
    );
  });

  test('blocks saving when contrast is below 4.5:1 and explains why', async ({ page }) => {
    const formatting = await openDesign(page, 'Contrast Guard');
    const customizer = formatting.locator('[data-slot="color-customizer"]');
    await customizer.locator('summary').click();
    await customizer.getByLabel('Text colour', { exact: true }).fill('#CCCCCC');
    await expect(customizer.locator('[data-slot="color-contrast"]')).toContainText('needs 4.5:1');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(customizer.getByRole('alert')).toContainText('at least 4.5:1');
    await expect(customizer.getByLabel('Text colour', { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await customizer.getByLabel('Text colour', { exact: true }).fill('not-a-colour');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(customizer.getByRole('alert')).toContainText('six-digit hex');

    // A dark background with an accent that disappears on it is blocked on the accent too.
    await customizer.getByLabel('Text colour', { exact: true }).fill('#FFFFFF');
    await customizer.getByRole('button', { name: /^Charcoal #20242A for background$/ }).click();
    await expect(customizer.locator('[data-slot="color-print-note"]')).toBeVisible();
    await formatting.getByLabel('Accent colour').selectOption('navy');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(formatting.getByRole('alert').first()).toBeVisible();
    await formatting.getByLabel('Accent colour').selectOption('none');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(formatting.getByRole('alert')).toHaveCount(0);
  });

  test('is keyboard operable, has no axe violations in either theme and no overflow at 390 px', async ({
    page,
  }) => {
    const formatting = await openDesign(page, 'Colour Accessibility');
    const customizer = formatting.locator('[data-slot="color-customizer"]');
    await customizer.locator('summary').focus();
    await page.keyboard.press('Enter');
    const background = customizer.getByLabel('Background colour', { exact: true });
    await background.focus();
    await page.keyboard.type('#F2F2F2');
    await expect(background).toHaveValue('#F2F2F2');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter'); // first swatch of the background group
    await expect(background).toHaveValue('#FFFFFF');

    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      // Colour transitions (rf-interactive) must finish, or axe samples mid-fade colours.
      await page.waitForTimeout(600);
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

test.describe('RF-307: compiled output', () => {
  for (const template of [
    'classic',
    'modern',
    'professional',
    'academic',
    'compact',
    'technical',
    'entry',
    'executive',
    'creative',
  ] as const) {
    test(`${template}: a dark page with light text compiles and renders dark`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.goto('/#/');
      await page.getByRole('button', { name: 'Try a sample resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      await page
        .locator('[data-slot="inline-template-selector"]')
        .locator(`[data-template-option="${template}"]`)
        .click();

      await page.getByRole('tab', { name: 'Design' }).click();
      const formatting = page.locator('[data-slot="formatting-settings-form"]');
      await formatting.getByLabel('Accent colour').selectOption('none');
      const customizer = formatting.locator('[data-slot="color-customizer"]');
      await customizer.locator('summary').click();
      await customizer.getByLabel('Background colour', { exact: true }).fill('#14213D');
      await customizer.getByLabel('Text colour', { exact: true }).fill('#F5F5F5');
      await customizer.getByLabel('Heading colour', { exact: true }).fill('#FFFFFF');
      await formatting.getByRole('button', { name: 'Save formatting' }).click();
      await expect(formatting.getByRole('alert')).toHaveCount(0);

      await page.getByRole('tab', { name: 'Content' }).click();
      await page.getByRole('button', { name: 'Compile PDF' }).click();
      const canvas = page.locator('canvas[data-slot="pdf-page-canvas"]');
      await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 120_000 });
      await expect(page.getByText(/compil(e|ation) (failed|error)/i)).toHaveCount(0);

      // The page corner is the page background: dark navy, not white (poll: the canvas paints after
      // `data-rendered` flips).
      await expect
        .poll(
          () =>
            canvas.evaluate((el: HTMLCanvasElement) => {
              const data = el.getContext('2d')!.getImageData(2, 2, 1, 1).data;
              return Math.max(data[0] ?? 255, data[1] ?? 255, data[2] ?? 255);
            }),
          { timeout: 30_000 },
        )
        .toBeLessThan(90);
    });
  }
});
