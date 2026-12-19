import { expect, test, type Locator, type Page } from '@playwright/test';

async function openSample(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
}

const section = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Resume sections' }).getByRole('button', { name });

/**
 * Presses the real mouse on `button` at the position it had before the click started, then
 * releases at that same position. A blur error that moves the button between the press and the
 * release makes the browser drop the click, which is the defect RF-262 fixes.
 */
async function pressAndRelease(page: Page, button: Locator) {
  // page.mouse does not scroll, so bring the button on screen first (and refocus is not needed).
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  if (!box) {
    throw new Error('Save button has no layout box');
  }
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
}

test.describe('RF-262: a Save click is not lost when a blur error appears', () => {
  test('Contact: invalid email, then a real mouse click on Save', async ({ page }) => {
    await openSample(page);
    const email = page.getByLabel('Email');
    await email.fill('bad@');
    await email.focus();
    await pressAndRelease(page, page.getByRole('button', { name: 'Save contact' }));
    // An invalid submit moves focus to the first invalid field. If the click was lost, focus is
    // left on the Save button instead.
    await expect(email).toBeFocused();
    await expect(page.getByRole('alert').filter({ hasText: /email/i }).first()).toBeVisible();
  });

  test('Summary: too-long summary, then a real mouse click on Save', async ({ page }) => {
    await openSample(page);
    await section(page, 'Summary').click();
    const summary = page.getByLabel('Summary', { exact: true });
    await summary.fill('x'.repeat(5001));
    await summary.focus();
    await pressAndRelease(page, page.getByRole('button', { name: 'Save summary' }));
    await expect(summary).toBeFocused();
  });

  test('Experience: invalid start year, then a real mouse click on Save (guard: its error already shows while typing)', async ({
    page,
  }) => {
    await openSample(page);
    await section(page, 'Experience').click();
    const year = page.getByLabel('Start year').first();
    await year.fill('20');
    await year.focus();
    await pressAndRelease(page, page.getByRole('button', { name: 'Save role details' }).first());
    await expect(year).toBeFocused();
  });

  test('Contact: a valid edit still saves with a mouse click', async ({ page }) => {
    await openSample(page);
    await page.getByLabel('Location').fill('Colombo, Sri Lanka');
    await pressAndRelease(page, page.getByRole('button', { name: 'Save contact' }));
    await expect(page.locator('[data-save-status="saved"]')).toBeVisible();
  });
});
