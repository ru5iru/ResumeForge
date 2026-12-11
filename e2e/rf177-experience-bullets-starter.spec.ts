import { expect, test } from '@playwright/test';

test.describe('RF-177: Experience List, Detail Form, Bullets, and Manual Entry Starter', () => {
  test('exercises Experience add/reorder/delete confirmation, partial dates, invalid range warning, Present toggle, and Bullet CRUD/reorder', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-177 Experience Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Navigate to Experience section -> empty state visible
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Experience' })
      .click();
    await expect(page.locator('[data-slot="experience-empty-state"]')).toBeVisible();

    // Add Role 1 -> test invalid date range (endYear < startYear) -> then Present toggle -> Save
    await page.getByRole('button', { name: 'Add role' }).click();
    const role1Card = page.locator('[data-slot="experience-card"]').first();
    await role1Card.getByLabel('Employer / Company').fill('Northstar Labs');
    await role1Card.getByLabel('Role / Title').fill('Staff Engineer');
    await role1Card.getByLabel('Start year').fill('2023');
    await role1Card.getByLabel('End year').fill('2020');
    await role1Card.getByRole('button', { name: 'Save role details' }).click();
    await expect(role1Card.getByRole('alert')).toBeVisible();

    await role1Card.getByLabel('I currently work in this role').check();
    await role1Card.getByRole('button', { name: 'Save role details' }).click();
    await expect(role1Card.getByRole('alert')).toContainText(
      /Current role cannot have an end date/i,
    );

    await role1Card.getByLabel('End year').fill('');
    await role1Card.getByRole('button', { name: 'Save role details' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience role/i }),
    ).toBeVisible();

    // Add 2 bullets to Role 1, reorder bullet 2 up, delete bullet 2, save bullets
    await role1Card.getByRole('button', { name: 'Add bullet' }).click();
    await role1Card.getByLabel('Bullet 1', { exact: true }).fill('First achievement.');
    await role1Card.getByRole('button', { name: 'Add bullet' }).click();
    await role1Card.getByLabel('Bullet 2', { exact: true }).fill('Second top achievement.');

    const bullet2Row = role1Card.locator('[data-slot="experience-bullet-row"]').nth(1);
    await bullet2Row.getByRole('button', { name: /Move.*up/i }).click();
    await expect(role1Card.getByLabel('Bullet 1', { exact: true })).toHaveValue(
      'Second top achievement.',
    );

    // Remove second bullet and save
    await role1Card
      .locator('[data-slot="experience-bullet-row"]')
      .nth(1)
      .getByRole('button', { name: /Remove/i })
      .click();
    await expect(role1Card.locator('[data-slot="experience-bullet-row"]')).toHaveCount(1);
    await role1Card.getByRole('button', { name: 'Save bullets' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience bullets/i }),
    ).toBeVisible();

    // Add Role 2, verify reorder up/down, and test Remove role confirmation (Cancel then Confirm)
    await page.getByRole('button', { name: 'Add role' }).click();
    await expect(page.locator('[data-slot="experience-card"]')).toHaveCount(2);
    const role2Card = page.locator('[data-slot="experience-card"]').nth(1);
    await role2Card.getByLabel('Employer / Company').fill('Beta Corp');
    await role2Card.getByLabel('Role / Title').fill('Engineer');
    await role2Card.getByRole('button', { name: 'Save role details' }).click();

    // Move Role 2 up -> becomes first card
    const moveRoleUp = role2Card.getByRole('button', { name: /Move.*up/i }).first();
    if (await moveRoleUp.isVisible()) {
      await moveRoleUp.click();
      await expect(page.locator('[data-slot="experience-card"]').first()).toContainText(
        'Beta Corp',
      );
    }

    // Request remove on Beta Corp -> Cancel preserves it -> Confirm removes it
    const betaCard = page
      .locator('[data-slot="experience-card"]', { hasText: 'Beta Corp' })
      .first();
    await betaCard
      .getByRole('button', { name: /Remove/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-slot="experience-card"]')).toHaveCount(2);

    await betaCard
      .getByRole('button', { name: /Remove/i })
      .first()
      .click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Remove|Delete/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-slot="experience-card"]')).toHaveCount(1);

    // Reload and confirm Role 1 + its reordered bullet persist
    await page.reload();
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Experience' })
      .click();
    await expect(page.locator('[data-slot="experience-card"]')).toHaveCount(1);
    await expect(page.getByLabel('Employer / Company')).toHaveValue('Northstar Labs');
    await expect(page.getByLabel('Bullet 1', { exact: true })).toHaveValue(
      'Second top achievement.',
    );
  });
});
