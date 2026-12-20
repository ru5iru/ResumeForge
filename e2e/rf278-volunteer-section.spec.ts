import { expect, test } from '@playwright/test';

test.describe('RF-278: Volunteering & Leadership section end-to-end', () => {
  test('adds, saves, persists across reload, and compiles a volunteer entry into real LaTeX and PDF', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Volunteering' })
      .click();

    const editor = page.locator('[data-slot="volunteer-editor"]');
    await expect(editor).toBeVisible();
    await editor.getByRole('button', { name: 'Add volunteer role' }).click();

    await editor.getByLabel('Organization').fill('Civic Code Alliance');
    await editor.getByLabel('Volunteer role', { exact: true }).fill('Community Mentor');
    await editor.getByLabel('Start year').fill('2022');
    await editor.getByLabel(/Ongoing volunteer role/i).check();
    await editor.getByRole('button', { name: 'Add highlight' }).click();
    await editor
      .getByLabel('Volunteer highlight 1')
      .fill('Guided 15 new open-source contributors.');
    await editor.getByRole('button', { name: 'Save volunteering' }).click();
    await expect(page.getByText('Saved volunteering & leadership')).toBeVisible();

    // Reload and verify persistence
    await page.reload();
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Volunteering' })
      .click();
    await expect(editor.getByLabel('Organization')).toHaveValue('Civic Code Alliance');
    await expect(editor.getByLabel('Volunteer role', { exact: true })).toHaveValue(
      'Community Mentor',
    );

    // Compile PDF and verify extracted PDF text contains Volunteering & Leadership and Civic Code Alliance
    await page.getByRole('button', { name: /^Compile PDF$/i }).click();
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: /Inspect extracted text/i }).click();
    const extracted = page.locator('[data-slot="ats-extracted-text-inspector"]');
    await expect(extracted).toContainText('Volunteering & Leadership');
    await expect(extracted).toContainText('Civic Code Alliance');
    await expect(extracted).toContainText('Community Mentor');
  });
});
