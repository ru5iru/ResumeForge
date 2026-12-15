import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-176: Editor Chrome, Autosave Bar, Contact, and Summary Forms', () => {
  test('exercises Contact fields, multiple links, javascript:/data: URL sanitization, link removal, Summary edit/clear, and JSON draft download', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-176 Contact Summary Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    await expect(
      page.getByRole('heading', { level: 1, name: 'RF-176 Contact Summary Resume' }),
    ).toBeVisible();

    // Verify EditorAutosaveBar is visible
    await expect(page.locator('[data-slot="editor-autosave-bar"]')).toBeVisible();

    // Fill all Contact fields
    await page.getByLabel('Full name', { exact: true }).fill('Grace Hopper');
    await page.getByLabel('Email', { exact: true }).fill('grace@example.com');
    await page.getByLabel('Phone', { exact: true }).fill('+1 555-0190');
    await page.getByLabel('Location', { exact: true }).fill('Arlington, VA');

    // Add 2 links, verify unsafe javascript: and data: protocols are marked inactive
    await page.getByRole('button', { name: 'Add link' }).click();
    await page.getByLabel('Link 1 label').fill('GitHub');
    await page.getByLabel('Link 1 URL').fill('javascript:alert(1)');
    await expect(page.locator('[data-link-state="inactive"]')).toBeVisible();
    await page.getByLabel('Link 1 URL').fill('data:text/html,<script>1</script>');
    await expect(page.locator('[data-link-state="inactive"]')).toBeVisible();
    await page.getByLabel('Link 1 URL').fill('https://github.com/grace-hopper');
    await expect(page.locator('[data-link-state="active"]')).toBeVisible();

    await page.getByRole('button', { name: 'Add link' }).click();
    await page.getByLabel('Link 2 label').fill('Blog');
    await page.getByLabel('Link 2 URL').fill('https://example.com/grace');
    // Remove link 2
    const removeButtons = page.getByRole('button', { name: /Remove link/i });
    await removeButtons.last().click();
    await expect(page.getByLabel('Link 2 label')).toHaveCount(0);

    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // Switch to Summary section -> fill multiline -> save -> clear -> save
    const sectionNav = page.locator('[data-slot="editor-section-nav"]');
    await sectionNav.getByRole('button', { name: 'Summary' }).click();
    const summaryInput = page.getByLabel('Summary', { exact: true });
    await summaryInput.fill('Compiler pioneer.\nMachine-independent languages.');
    await page.getByRole('button', { name: 'Save summary' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved summary/i })).toBeVisible();

    // Download emergency JSON draft from EditorAutosaveBar if button is present
    const draftBtn = page.getByRole('button', { name: /Download JSON draft/i });
    if (await draftBtn.isVisible()) {
      const downloadPromise = page.waitForEvent('download');
      await draftBtn.click();
      const download = await downloadPromise;
      const path = await download.path();
      expect(path).not.toBeNull();
      if (path) {
        const json = readFileSync(path, 'utf8');
        expect(json).toContain('Grace Hopper');
      }
    }

    // Clear summary via Clear summary button and verify reload persistence
    await page.getByRole('button', { name: 'Clear summary' }).click();
    await expect(summaryInput).toHaveValue('');
    await page.getByRole('button', { name: 'Save summary' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Excluded blank summary/i }),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Grace Hopper');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('grace@example.com');
    await expect(page.getByLabel('Link 1 URL')).toHaveValue('https://github.com/grace-hopper');
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Summary' })
      .click();
    await expect(page.getByLabel('Summary', { exact: true })).toHaveValue('');
  });
});
