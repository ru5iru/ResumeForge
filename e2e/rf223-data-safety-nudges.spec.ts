import { expect, test } from '@playwright/test';

test.describe('RF-223: Data-safety nudges', () => {
  test('shows persistent storage status without opening Settings, displays one dismissible backup reminder that persists, and records last backup date on export', async ({
    page,
  }) => {
    // 1. Fresh Dashboard with 0 resumes: persistent storage status visible, no backup reminder yet
    await page.goto('/#/');
    await expect(page.locator('[data-slot="dashboard-persistence-status"]')).toBeVisible();
    await expect(page.locator('[data-slot="dashboard-last-backup"]')).toContainText(
      'Never backed up',
    );
    await expect(page.locator('[data-slot="backup-reminder-banner"]')).toHaveCount(0);

    // 2. Create a resume -> return to Dashboard -> dismissible backup reminder appears
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-223 Safety Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    await page.goto('/#/');
    const reminder = page.locator('[data-slot="backup-reminder-banner"]');
    await expect(reminder).toBeVisible();
    await expect(reminder).toContainText('never been backed up');

    // 3. Dismiss reminder -> stays dismissed after reload
    await reminder.getByRole('button', { name: 'Dismiss reminder' }).click();
    await expect(reminder).toHaveCount(0);
    await page.reload();
    await expect(reminder).toHaveCount(0);

    // 4. Export full backup in Settings -> updates Last backup date on both Settings and Dashboard
    await page.goto('/#/settings');
    await expect(page.locator('[data-slot="settings-last-backup"]')).toContainText(
      'Never backed up',
    );
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export full backup (JSON)' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.json$/i);
    await expect(page.locator('[data-slot="settings-last-backup"]')).not.toContainText(
      'Never backed up',
    );

    await page.goto('/#/');
    await expect(page.locator('[data-slot="dashboard-last-backup"]')).not.toContainText(
      'Never backed up',
    );
  });
});
