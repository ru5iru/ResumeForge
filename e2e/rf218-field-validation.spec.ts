import { expect, test } from '@playwright/test';

test.describe('RF-218: Field-level validation with friendly wording', () => {
  test('shows inline field errors with limits and examples, moves focus to first error, and never reports success on invalid save', async ({
    page,
  }) => {
    await page.goto('/#/create');

    // Over-long resume title shows inline error + counter and focuses the title input
    const titleInput = page.locator('#create-resume-title');
    await titleInput.fill('T'.repeat(220));
    await expect(page.getByText('220 / 200 characters')).toBeVisible();
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page.getByRole('alert').first()).toContainText('Resume title must be 200');
    await expect(page.getByRole('alert').first()).not.toContainText(
      'Resume document failed validation',
    );
    await expect(titleInput).toBeFocused();

    // Valid title creates the resume
    await titleInput.fill('RF-218 Validation Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Email and phone hints are visible
    await expect(page.getByText(/jordan@example\.com/i)).toBeVisible();
    await expect(page.getByText(/Digits, spaces, and \+ - \( \)/i)).toBeVisible();

    const nameInput = page.getByLabel('Full name', { exact: true });
    const emailInput = page.getByLabel('Email', { exact: true });

    // Empty name is rejected on Save contact and never reports success
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: /Full name is required/ }),
    ).toBeVisible();
    await expect(nameInput).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: /\bSaved\b/i })).toHaveCount(0);

    // 5000-character name shows limit + current count, focuses name, and never reports success
    await nameInput.fill('A'.repeat(5000));
    await expect(page.getByText('5,000 / 200 characters')).toBeVisible();
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: /Full name must be 200 characters or fewer/ }),
    ).toBeVisible();
    await expect(nameInput).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: /\bSaved\b/i })).toHaveCount(0);

    // Valid name + bad email focuses email and never reports success
    await nameInput.fill('Ada Lovelace');
    await emailInput.fill('not-an-email');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: /Email must be a valid address/ }),
    ).toBeVisible();
    await expect(emailInput).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: /\bSaved\b/i })).toHaveCount(0);

    // Fixing email saves cleanly
    await emailInput.fill('ada@example.com');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: /\bSaved\b/i })
        .first(),
    ).toBeVisible();
  });
});
