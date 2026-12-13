import { expect, test, type Page } from '@playwright/test';

const panel = (page: Page) => page.locator('[data-slot="version-history"]');

async function openHistory(page: Page): Promise<void> {
  const disclosure = page.locator('[data-slot="version-history-disclosure"]');
  if (!(await disclosure.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await disclosure.locator('summary').click();
  }
}

test.describe('RF-207: version history with restore', () => {
  test('saves, compares and restores versions without losing the replaced content', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF207 History Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    const fullName = page.getByLabel('Full name', { exact: true });
    const location = page.getByLabel('Location', { exact: true });
    await fullName.fill('Version One');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved/i }).first()).toBeVisible();

    await openHistory(page);
    const history = panel(page);
    await expect(history.getByText('No saved versions yet')).toBeVisible();

    // Negative path: over-long name is rejected and cannot be saved
    const labelInput = history.getByLabel('Version name (optional)');
    await labelInput.fill('x'.repeat(121));
    await expect(history.getByRole('alert')).toContainText('at most 120');
    await expect(history.getByRole('button', { name: 'Save version' })).toBeDisabled();

    // Save a named version
    await labelInput.fill('Baseline');
    await history.getByRole('button', { name: 'Save version' }).click();
    await expect(history.getByRole('status').filter({ hasText: 'Version saved' })).toBeVisible();
    await expect(history.getByRole('list', { name: 'Saved versions' })).toContainText('Baseline');
    await expect(labelInput).toHaveValue('');

    // Change content, then compare
    await fullName.fill('Version Two');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved/i }).first()).toBeVisible();
    await history.getByRole('button', { name: /^Compare: Baseline/ }).click();
    await expect(history.locator('[data-slot="version-comparison"]')).toContainText(
      'Restoring this version would change',
    );
    await expect(history.locator('[data-slot="version-comparison"]')).toContainText('Contact');
    await history.getByRole('button', { name: /^Hide comparison/ }).click();
    await expect(history.locator('[data-slot="version-comparison"]')).toHaveCount(0);

    // Unsaved typing is flushed before restoring; Cancel changes nothing
    await location.fill('Pending Place');
    await history.getByRole('button', { name: /^Restore: Baseline/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Restore this version?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(fullName).toHaveValue('Version Two');
    await expect(location).toHaveValue('Pending Place');

    // Restore: baseline content returns, previous content is kept as a version
    await history.getByRole('button', { name: /^Restore: Baseline/ }).click();
    await dialog.getByRole('button', { name: 'Restore version' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      history.getByRole('status').filter({ hasText: 'Restored the version' }),
    ).toBeVisible();
    await expect(fullName).toHaveValue('Version One');
    await expect(location).toHaveValue('');
    const safety = history
      .getByRole('list', { name: 'Saved versions' })
      .getByRole('listitem')
      .first();
    await expect(safety).toContainText('Before restoring the version from');

    // Restore the safety version: Version Two and the pending location come back
    await safety.getByRole('button', { name: /^Restore: Before restoring/ }).click();
    await dialog.getByRole('button', { name: 'Restore version' }).click();
    await expect(dialog).toBeHidden();
    await expect(fullName).toHaveValue('Version Two');
    await expect(location).toHaveValue('Pending Place');

    // Persists across reload
    await page.reload();
    await openHistory(page);
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Version Two');
    await expect(
      panel(page).getByRole('list', { name: 'Saved versions' }).getByRole('listitem'),
    ).toHaveCount(3);
  });

  test('a version matching the current resume says so', async ({ page }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF207 Same Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    await openHistory(page);
    const history = panel(page);
    await history.getByRole('button', { name: 'Save version' }).click();
    await expect(history.getByRole('list', { name: 'Saved versions' })).toContainText(
      'Untitled version',
    );
    await history.getByRole('button', { name: /^Compare: Untitled version/ }).click();
    await expect(history.locator('[data-slot="version-comparison"]')).toContainText(
      'matches your current resume',
    );
  });
});
