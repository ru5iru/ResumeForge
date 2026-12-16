import { expect, test } from '@playwright/test';

test.describe('RF-173: Dashboard CRUD, Create Form, Resume List, and Delete Dialog', () => {
  test('exercises CreateResumeForm Cancel, blank-title default, A4/Letter radios, Open, Duplicate, and Delete Cancel/Escape/Confirm', async ({
    page,
  }) => {
    await page.goto('/#/');

    // Empty state on fresh workspace + Create your first resume CTA
    await expect(page.getByText('No resumes yet')).toBeVisible();
    await page.getByRole('link', { name: 'Create your first resume' }).click();
    await expect(page).toHaveURL(/#\/create$/);

    // Fill title + select Letter, then Cancel -> zero records written
    await page.locator('#create-resume-title').fill('Cancelled Draft');
    await page.getByRole('radio', { name: 'Letter' }).check();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/#\/$/);
    // Wait for the Dashboard to render before navigating again: a hash change that lands while the
    // route transition is still pending keeps the previous form state (a test-only race, RF-208).
    await expect(page.getByRole('heading', { level: 2, name: 'Your resumes' })).toBeVisible();
    await expect(page.getByText('Cancelled Draft')).toHaveCount(0);

    // Create with blank title (defaults to "Untitled Resume") and A4 radio
    await page.goto('/#/create');
    await page.getByRole('radio', { name: 'A4' }).check();
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Return to Dashboard and verify "Untitled Resume" exists
    await page.goto('/#/');
    await expect(page.getByText('Untitled Resume')).toBeVisible();

    // Create named resume with Letter page size
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-173 Systems Architect');
    await page.getByRole('radio', { name: 'Letter' }).check();
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    const createdEditorUrl = page.url();

    // Return to Dashboard, test Open link
    await page.goto('/#/');
    const card = page.locator('li', { hasText: 'RF-173 Systems Architect' }).first();
    await expect(card).toBeVisible();
    await card.getByRole('link', { name: 'Open' }).click();
    await expect(page).toHaveURL(createdEditorUrl);

    // Return to Dashboard, test Duplicate button
    await page.goto('/#/');
    const archCard = page.locator('li', { hasText: 'RF-173 Systems Architect' }).first();
    await archCard.getByRole('button', { name: 'Duplicate' }).click();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Created copy: Copy of RF-173 Systems Architect' }),
    ).toBeVisible();
    const copyHeading = page.getByRole('heading', { name: 'Copy of RF-173 Systems Architect' });
    await expect(copyHeading).toBeVisible();

    // Delete dialog: Cancel keeps resume
    const copyCard = page.locator('li', { hasText: 'Copy of RF-173 Systems Architect' }).first();
    await copyCard.getByRole('button', { name: 'Delete' }).click();
    const deleteDialog = page.getByRole('dialog');
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(copyHeading).toBeVisible();

    // Delete dialog: Escape keeps resume
    await copyCard.getByRole('button', { name: 'Delete' }).click();
    await expect(deleteDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(deleteDialog).toBeHidden();
    await expect(copyHeading).toBeVisible();

    // Delete dialog: Confirm permanently removes resume across reload
    await copyCard.getByRole('button', { name: 'Delete' }).click();
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: /Delete/i }).click();
    await expect(deleteDialog).toBeHidden();
    await expect(copyHeading).toHaveCount(0);

    await page.reload();
    await expect(copyHeading).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'RF-173 Systems Architect' })).toBeVisible();
  });
});
