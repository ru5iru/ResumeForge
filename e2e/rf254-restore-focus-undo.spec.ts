import { expect, test, type Page } from '@playwright/test';

const focusedTag = (page: Page) => page.evaluate(() => document.activeElement?.tagName);

async function createResume(page: Page, title: string) {
  await page.goto('/#/create');
  await page.getByLabel('Resume title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await expect(page).toHaveURL(/#\/editor\//);
}

test('RF-254: delete undo takes focus and survives leaving the dashboard', async ({ page }) => {
  await createResume(page, 'Undo across pages');
  await page.goto('/#/');
  await page
    .getByRole('button', { name: /^Delete/ })
    .first()
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Delete/ })
    .click();

  const undo = page.getByRole('button', { name: 'Undo delete' });
  await expect(undo).toBeFocused();

  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(undo).toBeVisible();
  await undo.click();
  await expect(page.getByRole('heading', { name: 'Undo across pages' })).toBeVisible();
  await expect.poll(() => focusedTag(page)).not.toBe('BODY');
});

test('RF-254: removing an entry never leaves focus on the page body', async ({ page }) => {
  await createResume(page, 'Focus after remove');
  await page
    .getByRole('navigation', { name: /section/i })
    .getByRole('button', { name: 'Skills' })
    .click();
  await page.getByRole('button', { name: 'Add category' }).click();
  await page.getByRole('button', { name: 'Remove category 1' }).click();

  const undo = page.locator('[data-slot="undo-removal"]').getByRole('button', { name: 'Undo' });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect.poll(() => focusedTag(page)).not.toBe('BODY');
});

test('RF-254: removing a role keeps focus on a control', async ({ page }) => {
  await createResume(page, 'Focus after role removal');
  await page
    .getByRole('navigation', { name: /section/i })
    .getByRole('button', { name: 'Experience' })
    .click();
  await page.getByRole('button', { name: 'Add role' }).click();
  await page
    .getByRole('button', { name: /^Remove role:/ })
    .first()
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm remove' }).click();

  await expect(page.locator('[data-slot="undo-removal"]')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await focusedTag(page)).not.toBe('BODY');
});
