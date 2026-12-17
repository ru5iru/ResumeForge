import { expect, test } from '@playwright/test';

test.describe('RF-219: Clear stale and contradictory status messages', () => {
  test('scopes status messages to their panel, clears on edit, and never shows prior success with a failed save', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-219 Status Messages Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // 1. Save Contact -> exactly one "Saved contact" status message in the Contact panel
    const nameInput = page.getByLabel('Full name', { exact: true });
    const emailInput = page.getByLabel('Email', { exact: true });
    await nameInput.fill('Ada Lovelace');
    await emailInput.fill('ada@example.com');
    await page.getByRole('button', { name: 'Save contact' }).click();

    const savedContact = page.getByRole('status').filter({ hasText: 'Saved contact' });
    await expect(savedContact).toHaveCount(1);
    await expect(savedContact).toBeVisible();

    // 2. Editing a field immediately clears the stale "Saved contact" message
    await page.getByLabel('Location', { exact: true }).fill('London');
    await expect(savedContact).toHaveCount(0);

    // 3. Save Contact again, then switch to Summary -> "Saved contact" must NOT appear in Summary
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(savedContact).toHaveCount(1);

    await page.getByRole('button', { name: 'Summary', exact: true }).click();
    await expect(savedContact).toHaveCount(0);

    // 4. Trigger a Summary validation failure -> error alert visible, zero "Saved contact" or "Saved summary"
    await page.getByLabel('Summary', { exact: true }).fill('S'.repeat(5100));
    await page.getByRole('button', { name: 'Save summary' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved contact|Saved summary/ }),
    ).toHaveCount(0);

    // 5. Switch back to Contact, enter invalid email, click Save contact -> no "Saved contact" alongside error
    await page.getByRole('button', { name: 'Contact', exact: true }).click();
    // The invalid summary cannot be saved, so leaving it asks first (RF-245).
    await page.getByRole('button', { name: 'Discard and switch' }).click();
    await emailInput.fill('bad-email');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: /Email must be a valid address/ }),
    ).toBeVisible();
    await expect(savedContact).toHaveCount(0);
  });
});
