import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function createResume(page: Page, title: string): Promise<string> {
  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  return new URL(page.url()).hash.replace('#/editor/', '');
}

test.describe('RF-256: target resume, not-found, forced colours, error focus, chunk failures', () => {
  test('Templates pre-selects no resume when several exist, however they were opened', async ({
    page,
  }) => {
    const alphaId = await createResume(page, 'Alpha CV');
    await createResume(page, 'Beta CV');
    await page.goto(`/#/editor/${alphaId}`);
    await expect(page.getByRole('heading', { name: 'Alpha CV' }).first()).toBeVisible();
    await page.goto('/#/templates');
    await expect(page.getByLabel('Apply template to')).toHaveValue('');
    await expect(page.locator('[data-slot="templates-target-summary"]')).toHaveCount(0);
  });

  test('an unknown resume link shows only a not-found message and a way back', async ({ page }) => {
    await page.goto('/#/editor/does-not-exist');
    await expect(page.getByRole('heading', { name: 'Resume not found' })).toBeVisible();
    await expect(page.getByText('Opening your resume')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Resume sections' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to dashboard' }).click();
    await expect(page).toHaveURL(/#\/$/);
  });

  test('selected section, tab and template stay distinguishable in forced-colours mode', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await createResume(page, 'Forced Colours CV');
    const nav = page.getByRole('navigation', { name: 'Resume sections' });
    const current = nav.locator('[aria-current="step"]');
    const other = nav.locator('button:not([aria-current])').first();
    const bg = async (locator: typeof current) =>
      locator.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await bg(current)).not.toBe(await bg(other));
    const color = await current.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(color).not.toBe('none');
  });

  test('a failed contact save moves focus to the invalid field', async ({ page }) => {
    await createResume(page, 'Focus CV');
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Full name', { exact: true }).fill('Amara Silva');
    await page.getByLabel('Full name', { exact: true }).press('Enter');
    await expect(page.getByLabel('Email')).toBeFocused();
  });

  test('the LaTeX editor explains how to leave it with the keyboard', async ({ page }) => {
    await createResume(page, 'Keyboard CV');
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    await expect(page.locator('[data-slot="latex-editor-keyboard-hint"]')).toContainText(
      /Esc, then Tab/i,
    );
  });

  test('a LaTeX editor download failure only fails that panel', async ({ page }) => {
    await page.route(/LatexCodeEditor/, (route) => route.abort('failed'));
    await createResume(page, 'Chunk CV');
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    await expect(page.locator('[data-slot="panel-load-failed"]')).toContainText(
      /LaTeX editor could not load/i,
    );
    await expect(page.getByRole('navigation', { name: 'Resume sections' })).toBeVisible();
    await expect(page.getByLabel('Full name', { exact: true })).toBeVisible();
  });
});
