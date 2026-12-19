import { expect, test } from '@playwright/test';
import { TEMPLATE_IDS } from '../src/modules/core/layout';

const SAMPLE_TEXT = `Pat Example
pat.example@example.invalid

Experience
Engineer — Acme Corp
- Built things`;

test.describe('RF-211: import as its own step and real template previews', () => {
  test('Import is reachable directly, from the navigation, from Create, and from old links', async ({
    page,
  }) => {
    // Direct address
    await page.goto('/#/import');
    await expect(page.getByRole('heading', { level: 1, name: 'Import a resume' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create blank resume' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Parse and review text' })).toBeVisible();

    // From the main navigation
    await page.goto('/#/');
    await page.getByRole('navigation').getByRole('link', { name: 'Import' }).click();
    await expect(page).toHaveURL(/#\/import$/);

    // Create no longer contains the import section, only a pointer to it
    await page.getByRole('link', { name: 'Create a blank resume' }).click();
    await expect(page).toHaveURL(/#\/create$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Create resume' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Parse and review text' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Import it from text' }).click();
    await expect(page).toHaveURL(/#\/import$/);

    // Old bookmarked link keeps working
    await page.goto('/#/create?import=1');
    await expect(page).toHaveURL(/#\/import$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Import a resume' })).toBeVisible();
  });

  test('importing works end to end from the new page, and empty input is rejected', async ({
    page,
  }) => {
    await page.goto('/#/import');
    await page.getByRole('button', { name: 'Parse and review text' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();

    await page.locator('#raw-resume-text').fill(SAMPLE_TEXT);
    await page.getByRole('button', { name: 'Parse and review text' }).click();
    await expect(page.locator('#review-resume-title')).toBeVisible();
    await page.locator('#review-resume-title').fill('RF211 Imported');
    // Back returns to the paste step with the text kept
    await page.getByRole('button', { name: /Back/ }).first().click();
    await expect(page.locator('#raw-resume-text')).toHaveValue(SAMPLE_TEXT);
  });

  test('template gallery shows thumbnails from real compiled PDFs, with a labelled fallback', async ({
    page,
  }) => {
    const expectedCount = TEMPLATE_IDS.length;
    await page.goto('/#/templates');
    const images = page.locator('[data-slot="template-compiled-preview"]');
    await expect(images).toHaveCount(expectedCount);
    for (let index = 0; index < expectedCount; index += 1) {
      const image = images.nth(index);
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
        .toBe(420);
      await expect(image).toHaveAttribute('alt', /first page of a compiled sample resume/);
    }

    // Negative path: thumbnails missing -> drawn specimen with a "synthetic" label, no broken image
    const failing = await page.context().newPage();
    await failing.route('**/template-previews/*.png', (route) => route.abort());
    await failing.goto('/#/templates');
    await expect(failing.locator('[data-slot="template-synthetic-preview"]')).toHaveCount(
      expectedCount,
    );
    await expect(failing.locator('[data-slot="template-compiled-preview"]')).toHaveCount(0);
  });
});
