import { expect, test } from '@playwright/test';

test.describe('RF-231: Guard in-app navigation while changes are unsaved', () => {
  test('blocks link click and browser Back while unsaved, supports Stay, Save and leave, Leave without saving, and clears once autosave confirms', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('RF-231 Guard Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    const editorUrl = page.url();

    // Open Summary section
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    const summaryBox = page.getByRole('textbox', { name: /Summary/i });

    // 1. Type unsaved text and immediately click Dashboard -> dialog appears; Stay keeps text intact
    await summaryBox.fill('Unsaved summary line one.');
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Dashboard', exact: true })
      .click();

    const dialog = page.getByRole('dialog', { name: /You have unsaved changes/i });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Stay' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(editorUrl);
    await expect(summaryBox).toHaveValue('Unsaved summary line one.');

    // 2. Click Dashboard again -> Save and leave persists the text and navigates to Dashboard
    await summaryBox.fill('Saved via Save and leave.');
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Dashboard', exact: true })
      .click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Save and leave' }).click();
    await expect(page).toHaveURL(/#\/$/);

    // Reopen and confirm the saved summary persisted
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await expect(summaryBox).toHaveValue('Saved via Save and leave.');

    // 3. Type again and press browser Back -> dialog appears; Leave without saving discards and leaves
    await summaryBox.fill('Discarded summary edit.');
    await page.goBack();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page).toHaveURL(/#\/$/);

    // Reopen and confirm the discarded text was NOT saved
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await expect(summaryBox).toHaveValue('Saved via Save and leave.');

    // 4. Once autosave confirms, clicking Dashboard navigates immediately with NO dialog
    await summaryBox.fill('Confirmed autosaved summary.');
    const autosaveStatus = page.locator('[data-slot="editor-autosave-bar"] [data-save-status]');
    await expect(autosaveStatus).toHaveAttribute('data-save-status', 'saved');
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Dashboard', exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/#\/$/);
  });
});
