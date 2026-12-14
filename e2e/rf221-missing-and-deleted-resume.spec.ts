import { expect, test } from '@playwright/test';

test.describe('RF-221: Recover when a resume is missing or deleted elsewhere', () => {
  test('shows a clear not-found screen with Back to dashboard for an unknown ID', async ({
    page,
  }) => {
    await page.goto('/#/editor/missing-id-does-not-exist');

    const notFound = page.locator('[data-slot="resume-not-found"]');
    await expect(notFound).toBeVisible();
    await expect(notFound).toContainText("doesn't exist or was deleted");
    await expect(page.getByRole('button', { name: 'Start blank resume manually' })).toHaveCount(0);

    await notFound.getByRole('link', { name: 'Back to dashboard' }).click();
    await expect(page).toHaveURL(/#\/$/);
  });

  test('offers Save as new copy and keeps typed edits when another tab deletes the resume', async ({
    context,
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Cross-Tab Target Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    const originalUrl = page.url();

    // Delete the resume from a second tab
    const tabB = await context.newPage();
    await tabB.goto('/#/');
    await tabB.getByRole('button', { name: 'Delete Cross-Tab Target Resume' }).click();
    await tabB.getByRole('dialog').getByRole('button', { name: 'Delete resume' }).click();
    await expect(
      tabB.getByRole('heading', { level: 3, name: 'Cross-Tab Target Resume' }),
    ).toHaveCount(0);
    await tabB.close();

    // Type new edits in Tab A and save -> shows deleted-elsewhere banner with Save as new copy
    await page.getByLabel('Full name', { exact: true }).fill('Recovered Author');
    await page.getByLabel('Email', { exact: true }).fill('recovered@example.com');
    await page.getByRole('button', { name: 'Save contact' }).click();

    const banner = page.locator('[data-slot="deleted-elsewhere-banner"]');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('deleted in another tab');

    await banner.getByRole('button', { name: 'Save as new copy' }).click();
    await expect(page).not.toHaveURL(originalUrl);
    await expect(page).toHaveURL(/#\/editor\//);

    // Reload to confirm the recovered copy persisted with the typed edits
    await page.reload();
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Recovered Author');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('recovered@example.com');
  });
});
