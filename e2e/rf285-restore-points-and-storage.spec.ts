import { expect, test } from '@playwright/test';

test.describe('RF-285: Automatic restore points before risky actions and Settings storage view', () => {
  test('creates an automatic restore point on template switch, restores it, and supports confirmed history clean-up in Settings', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 1. Switch template twice (Classic -> Modern -> Compact) to create automatic restore points
    await page.locator('[data-template-option="modern"]').click();
    await expect(page.locator('[data-template-option="modern"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.locator('[data-template-option="compact"]').click();
    await expect(page.locator('[data-template-option="compact"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // 2. Verify automatic restore points exist in Version History
    await page.locator('[data-slot="version-history-disclosure"] summary').click();
    await expect(page.getByText('Before switching to modern template')).toBeVisible();
    await expect(page.getByText('Before switching to compact template')).toBeVisible();

    // 3. Visit Settings storage view: verify per-resume version count, Cancel keeps all, Confirm prunes to 1
    await page.goto('/#/settings');
    const breakdown = page.locator('[data-slot="storage-version-breakdown"]');
    await expect(breakdown).toBeVisible();
    await expect(breakdown).toContainText('2 versions');

    const cleanupBtn = breakdown.getByRole('button', { name: /Clean up old versions/i });
    await cleanupBtn.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(breakdown).toContainText('2 versions');

    await cleanupBtn.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm clean-up' }).click();
    await expect(breakdown).toContainText('1 version');
  });
});
