import { expect, test } from '@playwright/test';

test('verifies keyboard, label association, error states, and dialog focus restoration', async ({
  page,
}) => {
  await page.goto('/');

  const openTrigger = page.getByRole('button', { name: 'New resume dialog' });
  await openTrigger.focus();
  await expect(openTrigger).toBeFocused();

  // Open dialog via keyboard Enter
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Create draft title' });
  await expect(dialog).toBeVisible();

  // Initial focus moves to the labeled input inside the dialog
  const input = page.getByLabel('Resume title');
  await expect(input).toBeFocused();

  // Submitting empty form triggers accessible error alert and aria-invalid
  await page.getByRole('button', { name: 'Save title' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Enter a resume title before continuing.');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(input).toBeFocused();

  // Escape closes the dialog and restores focus to the trigger button
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(openTrigger).toBeFocused();

  // Reopen, fill valid input, submit via Enter, and verify saved status
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await page.getByText('Resume title').click();
  await expect(input).toBeFocused();
  await input.fill('Staff Systems Engineer');
  await page.keyboard.press('Enter');

  await expect(dialog).toBeHidden();
  await expect(openTrigger).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Draft title ready:' })).toContainText(
    'Draft title ready: Staff Systems Engineer',
  );
});
