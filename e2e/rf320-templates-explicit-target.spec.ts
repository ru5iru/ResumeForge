import { expect, test, type Page } from '@playwright/test';

// RF-320: the Templates page never defaults to the last-opened resume.

async function createResume(page: Page, title: string): Promise<string> {
  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  return new URL(page.url()).hash.replace('#/editor/', '');
}

test.describe('RF-320: explicit target resume on the Templates page', () => {
  test('with several resumes nothing is selected and Apply is disabled until one is chosen', async ({
    page,
  }) => {
    const alphaId = await createResume(page, 'Alpha CV');
    await createResume(page, 'Beta CV');

    await page.goto('/#/templates');
    const picker = page.getByLabel('Apply template to');
    await expect(picker).toHaveValue('');
    await expect(page.locator('[data-slot="templates-target-hint"]')).toContainText(
      'Choose a resume',
    );
    const useButtons = page.getByRole('button', { name: /^Use / });
    expect(await useButtons.count()).toBeGreaterThan(5);
    for (const button of await useButtons.all()) {
      await expect(button).toBeDisabled();
    }
    // No template looks selected while there is no target.
    await expect(page.getByRole('button', { name: 'Selected' })).toHaveCount(0);

    await picker.selectOption(alphaId);
    await expect(page.locator('[data-slot="templates-target-hint"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Use Modern/ })).toBeEnabled();
    await page.getByRole('button', { name: /^Use Modern/ }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Applied modern template to "Alpha CV"/i }),
    ).toBeVisible();

    // The other resume was not touched.
    await page.goto('/#/');
    await expect(page.getByText('Beta CV').first()).toBeVisible();
  });

  test('the choice is not remembered from the last-opened resume on a fresh visit', async ({
    page,
  }) => {
    await createResume(page, 'Alpha CV');
    const betaId = await createResume(page, 'Beta CV');
    await page.goto(`/#/editor/${betaId}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Beta CV' })).toBeVisible();
    await page.goto('/#/templates');
    await expect(page.getByLabel('Apply template to')).toHaveValue('');
  });

  test('a single resume is selected for you and templates apply right away', async ({ page }) => {
    const onlyId = await createResume(page, 'Only CV');
    await page.goto('/#/templates');
    await expect(page.getByLabel('Apply template to')).toHaveValue(onlyId);
    await expect(page.locator('[data-slot="templates-target-hint"]')).toHaveCount(0);
    await page.getByRole('button', { name: /^Use Academic/ }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Applied academic template to "Only CV"/i }),
    ).toBeVisible();
  });
});
