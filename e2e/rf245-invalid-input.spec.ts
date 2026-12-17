import { expect, test, type Page } from '@playwright/test';

async function openSample(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
}

const section = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Resume sections' }).getByRole('button', { name });

const dashboard = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Primary' })
    .getByRole('link', { name: 'Dashboard', exact: true });

test.describe('RF-245: invalid input is never dropped silently', () => {
  test('section switch asks first and Stay keeps every typed value', async ({ page }) => {
    await openSample(page);
    await section(page, 'Experience').click();
    const year = page.getByLabel('Start year').first();
    const location = page.getByLabel('Location').first();
    const original = await location.inputValue();
    await year.fill('20');
    await location.fill('NEW LOCATION');
    await expect(page.locator('[data-save-status="dirty"]')).toHaveText('Unsaved edits');

    await section(page, 'Summary').click();
    const dialog = page.getByRole('dialog', { name: 'This section is not saved' });
    await expect(dialog).toContainText('4-digit year');
    await dialog.getByRole('button', { name: 'Stay and fix' }).click();
    await expect(location).toHaveValue('NEW LOCATION');

    await section(page, 'Summary').click();
    await dialog.getByRole('button', { name: 'Discard and switch' }).click();
    await section(page, 'Experience').click();
    await expect(location).toHaveValue(original);
  });

  test('fixing the field saves the whole form', async ({ page }) => {
    await openSample(page);
    await section(page, 'Experience').click();
    const year = page.getByLabel('Start year').first();
    await year.fill('20');
    await page.getByLabel('Location').first().fill('NEW LOCATION');
    await year.fill('2020');
    await expect(page.locator('[data-save-status="saved"]')).toBeVisible();
    await page.reload();
    await section(page, 'Experience').click();
    await expect(page.getByLabel('Location').first()).toHaveValue('NEW LOCATION');
  });

  test('leaving the editor asks first, without offering Save and leave', async ({ page }) => {
    await openSample(page);
    await page.getByLabel('Email').fill('bad@');
    await page.getByLabel('Full name').fill('Changed Name');
    await dashboard(page).click();
    const dialog = page.getByRole('dialog', { name: 'You have unsaved changes' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Save and leave' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Stay' }).click();
    await expect(page.getByLabel('Full name')).toHaveValue('Changed Name');
  });

  test('a list editor with an incomplete row is guarded too', async ({ page }) => {
    await openSample(page);
    await section(page, 'Education').click();
    const add = page.getByRole('button', { name: 'Add education' });
    // A blank row holds nothing to lose, so it does not interrupt.
    await add.click();
    await section(page, 'Summary').click();
    await section(page, 'Education').click();
    await expect(add).toBeVisible();

    await add.click();
    await page.getByLabel('Grade / GPA').fill('3.8');
    await section(page, 'Summary').click();
    await expect(page.getByRole('dialog', { name: 'This section is not saved' })).toBeVisible();
  });
});
