import { expect, test } from '@playwright/test';

test('verifies keyboard, label association, and real dialog focus restoration', async ({
  page,
}) => {
  // Create a real resume so we can exercise the real Delete confirmation Dialog on Dashboard
  await page.goto('/#/create');
  const titleInput = page.getByLabel('Resume title');
  await page.getByText('Resume title').click();
  await expect(titleInput).toBeFocused();
  await titleInput.fill('Staff Systems Engineer');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);

  await page.goto('/#/');
  const deleteTrigger = page.getByRole('button', { name: 'Delete Staff Systems Engineer' });
  await deleteTrigger.focus();
  await expect(deleteTrigger).toBeFocused();

  // Open real delete confirmation dialog via keyboard Enter
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Delete resume?' });
  await expect(dialog).toBeVisible();

  // Escape closes the dialog and restores focus to the trigger button
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(deleteTrigger).toBeFocused();

  // Confirming delete persists removal
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: 'Delete resume' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 3, name: 'Staff Systems Engineer' })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('status').filter({ hasText: 'Deleted resume: Staff Systems Engineer' }),
  ).toBeVisible();
});
