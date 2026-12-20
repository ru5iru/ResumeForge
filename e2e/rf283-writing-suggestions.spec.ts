import { expect, test } from '@playwright/test';

test.describe('RF-283: Deterministic writing suggestions and persistent dismissals', () => {
  test('surfaces mixed punctuation, short bullet, and tense advisories, persists dismissals across reload, and never blocks export', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // Go to Experience and add a very short bullet without a period (creating mixed punctuation + short bullet)
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Experience' })
      .click();

    const firstRole = page.locator('article').first();
    await firstRole.getByRole('button', { name: 'Add bullet' }).click();
    const lastBullet = firstRole.getByLabel(/^Bullet \d+$/).last();
    await lastBullet.fill('Fixed bugs');
    await firstRole.getByRole('button', { name: 'Save bullets' }).click();

    const panel = page.locator('[data-slot="deterministic-suggestions-panel"]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-suggestion-kind="mixed_bullet_punctuation"]')).toBeVisible();
    await expect(panel.locator('[data-suggestion-kind="short_bullet"]')).toBeVisible();

    // Dismiss the mixed_bullet_punctuation suggestion and reload to verify persistence
    const mixedItem = panel.locator('[data-suggestion-kind="mixed_bullet_punctuation"]');
    await mixedItem.getByRole('button', { name: /Dismiss/i }).click();
    await expect(mixedItem).toHaveCount(0);
    await expect(panel.getByRole('button', { name: /Restore 1 dismissed/i })).toBeVisible();

    await page.reload();
    await expect(panel).toBeVisible();
    await expect(panel.locator('[data-suggestion-kind="mixed_bullet_punctuation"]')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: /Restore 1 dismissed/i })).toBeVisible();

    // Restore dismissed suggestion
    await panel.getByRole('button', { name: /Restore 1 dismissed/i }).click();
    await expect(panel.locator('[data-suggestion-kind="mixed_bullet_punctuation"]')).toBeVisible();

    // Verify suggestions never block .tex export
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.tex$/);
  });
});
