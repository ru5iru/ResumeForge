import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function createResume(page: Page, title: string, fullName: string): Promise<void> {
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
  await page.getByLabel('Full name', { exact: true }).fill(fullName);
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved/i }).first()).toBeVisible();
}

test.describe('RF-206: rename and single-resume backup', () => {
  test('renames from the Dashboard with validation, persists across reload, and cancels without changes', async ({
    page,
  }) => {
    await createResume(page, 'RF206 Dash Original', 'Dash Person');
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Rename RF206 Dash Original' }).click();

    const dialog = page.getByRole('dialog', { name: 'Rename resume' });
    const input = dialog.getByLabel('Resume name');
    await expect(input).toHaveValue('RF206 Dash Original');
    await expect(input).toBeFocused();

    // Negative paths: blank, too long
    await input.fill('   ');
    await expect(dialog.getByRole('alert')).toContainText('Enter a name');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog).toBeVisible();
    await input.fill('x'.repeat(201));
    await expect(dialog.getByRole('alert')).toContainText('at most 200');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();

    // Cancel changes nothing
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'RF206 Dash Original' })).toBeVisible();

    // Escape also closes without changes
    await page.getByRole('button', { name: 'Rename RF206 Dash Original' }).click();
    await input.fill('Should not persist');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'RF206 Dash Original' })).toBeVisible();

    // Enter submits a valid, Unicode, trimmed name
    await page.getByRole('button', { name: 'Rename RF206 Dash Original' }).click();
    await input.fill('  RF206 Renamed José  ');
    await input.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: 'Renamed resume to' })).toContainText(
      'RF206 Renamed José',
    );

    await page.reload();
    await expect(page.getByRole('heading', { name: 'RF206 Renamed José' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'RF206 Dash Original' })).toHaveCount(0);
  });

  test('renames from the editor, keeps unsaved typing, and survives reload', async ({ page }) => {
    await createResume(page, 'RF206 Editor Original', 'Editor Person');
    await page.getByLabel('Location', { exact: true }).fill('Colombo');

    await page.getByRole('button', { name: 'Rename RF206 Editor Original' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename resume' });
    await dialog.getByLabel('Resume name').fill('RF206 Editor Renamed');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-slot="editor-resume-title"]')).toHaveText(
      'RF206 Editor Renamed',
    );
    await expect(page.getByRole('status').filter({ hasText: 'Renamed resume to' })).toBeVisible();
    // The unsaved Location typed before renaming is still in the field
    await expect(page.getByLabel('Location', { exact: true })).toHaveValue('Colombo');

    await page.reload();
    await expect(page.locator('[data-slot="editor-resume-title"]')).toHaveText(
      'RF206 Editor Renamed',
    );
    await expect(page.getByLabel('Location', { exact: true })).toHaveValue('Colombo');
  });

  test('a rename that races another tab reports the conflict and succeeds on retry', async ({
    page,
    context,
  }) => {
    await createResume(page, 'RF206 Conflict Original', 'Conflict Person');
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Rename RF206 Conflict Original' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename resume' });

    // Another tab saves a new revision while the dialog is open
    const tab2 = await context.newPage();
    await tab2.goto('/#/');
    await tab2.getByRole('link', { name: 'Open editor' }).first().click();
    await tab2.getByLabel('Location', { exact: true }).fill('Elsewhere');
    await tab2.getByRole('button', { name: 'Save contact' }).click();
    await expect(tab2.getByRole('status').filter({ hasText: /Saved/i }).first()).toBeVisible();
    await tab2.close();

    await dialog.getByLabel('Resume name').fill('RF206 Conflict Renamed');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog.getByRole('alert')).toContainText(/modified in another/i);

    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'RF206 Conflict Renamed' })).toBeVisible();
  });

  test('exports one resume from the Dashboard and the editor, and restores it into an empty profile', async ({
    page,
  }) => {
    await createResume(page, 'RF206 Backup Source', 'Backup Person');
    await createResume(page, 'RF206 Other Resume', 'Other Person');

    // Dashboard export contains only the chosen resume
    await page.goto('/#/');
    const dashDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export backup of RF206 Backup Source' }).click();
    const download = await dashDownload;
    expect(download.suggestedFilename()).toMatch(/backup\.json$/);
    const json = readFileSync((await download.path())!, 'utf8');
    expect(json).toContain('"scope": "single-resume"');
    expect(json).toContain('Backup Person');
    expect(json).not.toContain('Other Person');
    await expect(page.getByRole('status').filter({ hasText: 'Exported backup of' })).toBeVisible();

    // Editor export saves pending edits first
    await page.getByRole('link', { name: 'Open editor' }).last().click();
    await page.waitForURL(/#\/editor\//);
    const editorTitle = await page.locator('[data-slot="editor-resume-title"]').textContent();
    await page.getByLabel('Location', { exact: true }).fill('Pending Place');
    const editorDownload = page.waitForEvent('download');
    await page
      .locator('[data-slot="editor-export-menu"]')
      .getByRole('button', { name: 'Export', exact: true })
      .click();
    await page.getByRole('button', { name: `Export backup of ${editorTitle}` }).click();
    const editorJson = readFileSync((await (await editorDownload).path())!, 'utf8');
    expect(editorJson).toContain('Pending Place');

    // Empty the profile, then restore the Dashboard backup
    await page.goto('/#/');
    for (const title of ['RF206 Backup Source', 'RF206 Other Resume']) {
      await page.getByRole('button', { name: `Delete ${title}` }).click();
      await page
        .getByRole('dialog', { name: 'Delete resume?' })
        .getByRole('button', { name: 'Delete resume' })
        .click();
      await expect(page.getByRole('heading', { name: title })).toHaveCount(0);
    }
    await expect(page.getByText('No resumes yet')).toBeVisible();

    await page.goto('/#/settings');
    await page.getByLabel('Import backup JSON file').setInputFiles({
      name: 'single.json',
      mimeType: 'application/json',
      buffer: Buffer.from(json, 'utf8'),
    });
    const preview = page.locator('[data-slot="restore-preview"]');
    await expect(preview).toBeVisible();
    await preview
      .getByLabel('I confirm that I want to apply this restore mode to my local ResumeForge data.')
      .check();
    await preview.getByRole('button', { name: 'Confirm restore' }).click();
    await expect(preview).toBeHidden();

    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: 'RF206 Backup Source' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'RF206 Other Resume' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Backup Person');
  });
});
