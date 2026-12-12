import { expect, test } from '@playwright/test';

test.describe('RF-193: Preserve custom LaTeX drafts', () => {
  test('persists unsaved custom LaTeX edits across reload with Restore and Discard recovery options', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Custom LaTeX Draft Recovery');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Enter custom LaTeX mode
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    await expect(page.locator('[data-slot="editor-source-workspace"]')).toHaveAttribute(
      'data-source-mode',
      'custom',
    );

    // Type an unsaved custom edit without clicking "Save custom LaTeX"
    const cmContent = page.locator('[data-slot="latex-code-editor"] .cm-content');
    await cmContent.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\n% RF-193 UNSAVED CUSTOM DRAFT');
    await expect(cmContent).toContainText('% RF-193 UNSAVED CUSTOM DRAFT');

    // Allow the 350 ms debounced draft save to write to IndexedDB
    await page.waitForTimeout(600);

    // Accept the beforeunload warning on reload (proving the unload guard fires too)
    let unloadDialogSeen = false;
    page.once('dialog', (dialog) => {
      unloadDialogSeen = true;
      void dialog.accept();
    });
    await page.reload();
    expect(unloadDialogSeen).toBe(true);

    // Recovery banner appears with Restore unsaved edits and Discard
    const recoveryBanner = page.locator('[data-slot="custom-source-draft-recovery"]');
    await expect(recoveryBanner).toBeVisible();
    await recoveryBanner.getByRole('button', { name: 'Restore unsaved edits' }).click();
    await expect(recoveryBanner).toHaveCount(0);
    await expect(page.locator('[data-slot="latex-code-editor"] .cm-content')).toContainText(
      '% RF-193 UNSAVED CUSTOM DRAFT',
    );

    // Wait for draft re-persist, reload again, and Discard
    await page.waitForTimeout(600);
    page.once('dialog', (dialog) => void dialog.accept());
    await page.reload();
    await expect(recoveryBanner).toBeVisible();
    await recoveryBanner.getByRole('button', { name: 'Discard' }).click();
    await expect(recoveryBanner).toHaveCount(0);

    // After reload, discarded draft does not reappear
    await page.reload();
    await expect(recoveryBanner).toHaveCount(0);
    await expect(page.locator('[data-slot="latex-code-editor"] .cm-content')).not.toContainText(
      '% RF-193 UNSAVED CUSTOM DRAFT',
    );
  });
});
