import { expect, test } from '@playwright/test';

test.describe('RF-194: Keep the open resume through the Editor nav link', () => {
  test('returns to the last opened resume when navigating to Settings and clicking Editor, and shows starter when zero resumes exist', async ({
    page,
  }) => {
    // 1. With zero resumes, Editor nav shows the manual entry starter
    await page.goto('/#/');
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Editor', exact: true })
      .click();
    await expect(page).toHaveURL(/#\/editor$/);
    await expect(page.getByRole('button', { name: 'Start blank resume manually' })).toBeVisible();

    // 2. Create two resumes so we verify it returns specifically to the last OPENED one (not just latest created)
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('First Target Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    const firstEditorUrl = page.url();

    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Second Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Reopen First Target Resume explicitly
    await page.goto(firstEditorUrl);
    await expect(page.getByText('First Target Resume', { exact: true })).toBeVisible();

    // Visit Settings, then click Editor nav link -> same resume opens
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Settings', exact: true })
      .click();
    await expect(page).toHaveURL(/#\/settings$/);

    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Editor', exact: true })
      .click();
    await expect(page).toHaveURL(firstEditorUrl);
    await expect(page.getByText('First Target Resume', { exact: true })).toBeVisible();
  });
});
