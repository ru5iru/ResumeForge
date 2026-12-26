import { expect, test } from '@playwright/test';

test.describe('RF-323 getting started checklist can be reopened', () => {
  test('Hide leaves a way back that persists and works from the keyboard', async ({ page }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: /try a sample resume/i }).click();
    await expect(page.getByRole('heading', { name: /sample resume/i }).first()).toBeVisible();

    const checklist = page.locator('[data-slot="first-resume-checklist"]');
    const reopen = page.getByRole('button', { name: 'Show getting started' });
    await expect(checklist).toBeVisible();
    await expect(reopen).toHaveCount(0);

    await checklist.getByRole('button', { name: 'Hide checklist' }).click();
    await expect(checklist).toHaveCount(0);
    await expect(reopen).toBeVisible();

    // Persists across a reload: still hidden, still reopenable.
    await page.reload();
    await expect(checklist).toHaveCount(0);
    await expect(reopen).toBeVisible();

    // Keyboard reopen.
    await reopen.focus();
    await page.keyboard.press('Enter');
    await expect(checklist).toBeVisible();
    await expect(reopen).toHaveCount(0);

    // Reopened state persists across a reload too.
    await page.reload();
    await expect(checklist).toBeVisible();
  });

  test('stays on one row with the toolbar at desktop width and has no overflow at 390 px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/');
    await page.getByRole('button', { name: /try a sample resume/i }).click();
    await expect(page.getByRole('heading', { name: /sample resume/i }).first()).toBeVisible();
    await page
      .locator('[data-slot="first-resume-checklist"]')
      .getByRole('button', { name: 'Hide checklist' })
      .click();
    const reopen = page.getByRole('button', { name: 'Show getting started' });
    await expect(reopen).toBeVisible();
    const box = await reopen.boundingBox();
    expect(box?.height ?? 99).toBeLessThanOrEqual(40);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(reopen).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
