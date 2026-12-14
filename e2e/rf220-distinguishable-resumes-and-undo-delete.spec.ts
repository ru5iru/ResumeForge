import { expect, test } from '@playwright/test';

test.describe('RF-220: Distinguishable saved resumes and recoverable deletion', () => {
  test('gives three blank resumes unique titles, shows card previews, and restores a deleted resume with its version snapshot via Undo', async ({
    page,
  }) => {
    // Create 3 blank resumes with empty title
    for (let i = 0; i < 3; i += 1) {
      await page.goto('/#/create');
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await page.waitForURL(/#\/editor\//);
    }

    // Add details and a version snapshot to the 3rd resume ("Untitled Resume 3")
    await page.getByLabel('Full name', { exact: true }).fill('Grace Hopper');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved contact' })).toBeVisible();

    await page.locator('[data-slot="version-history-disclosure"] summary').click();
    await page.getByLabel('Version name (optional)').fill('Milestone snapshot');
    await page.getByRole('button', { name: 'Save version' }).click();
    await expect(page.getByText('Milestone snapshot')).toBeVisible();

    // Dashboard shows all 3 unique titles + card preview
    await page.goto('/#/');
    await expect(
      page.getByRole('heading', { level: 3, name: 'Untitled Resume', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Untitled Resume 2', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Untitled Resume 3', exact: true }),
    ).toBeVisible();
    await expect(
      page.locator('[data-slot="resume-card-preview"]').filter({ hasText: 'Grace Hopper' }),
    ).toBeVisible();

    // Delete "Untitled Resume 3" -> disappears and shows 15-second Undo banner
    await page.getByRole('button', { name: 'Delete Untitled Resume 3' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete resume' }).click();

    await expect(
      page.getByRole('heading', { level: 3, name: 'Untitled Resume 3', exact: true }),
    ).toHaveCount(0);
    const undoBanner = page.locator('[data-slot="undo-delete-resume"]');
    await expect(undoBanner).toBeVisible();
    await expect(undoBanner).toContainText('Untitled Resume 3');

    // Undo restores the resume and its saved version snapshot
    await undoBanner.getByRole('button', { name: 'Undo delete' }).click();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Untitled Resume 3', exact: true }),
    ).toBeVisible();

    // Open restored resume and verify both Contact and Version snapshot survived
    const card = page.locator('li').filter({ hasText: 'Untitled Resume 3' });
    await card.getByRole('link', { name: 'Open editor' }).click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Grace Hopper');
    await page.locator('[data-slot="version-history-disclosure"] summary').click();
    await expect(page.getByText('Milestone snapshot')).toBeVisible();
  });
});
