import { expect, test, type Page } from '@playwright/test';

async function editCustomSource(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  const workspace = page.locator('[data-slot="editor-source-workspace"]');
  await workspace.getByRole('button', { name: 'Edit custom LaTeX' }).click();
  const editor = workspace.getByRole('textbox', { name: 'Custom LaTeX source editor' });
  await editor.click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('% HAND EDIT MARKER\n');
  await expect(editor).toContainText('HAND EDIT MARKER');
  return { workspace, editor };
}

const confirm = (page: Page) => page.getByRole('dialog', { name: 'Replace your custom LaTeX?' });

test.describe('RF-246: custom LaTeX is confirmed and preserved', () => {
  // RF-263: slow the CPU down so a duplicate editor control during loading would show up reliably.
  test.beforeEach(async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  });

  test('Cancel keeps the source', async ({ page }) => {
    const { workspace, editor } = await editCustomSource(page);
    await workspace.getByRole('button', { name: 'Return to generated mode' }).first().click();
    await confirm(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(editor).toContainText('HAND EDIT MARKER');
  });

  test('replacing saves a version that brings the source back', async ({ page }) => {
    const { workspace, editor } = await editCustomSource(page);
    await workspace.getByRole('button', { name: 'Return to generated mode' }).first().click();
    await confirm(page).getByRole('button', { name: 'Save a version and replace' }).click();
    await expect(workspace.getByRole('button', { name: 'Edit custom LaTeX' })).toBeVisible();

    await page.getByText('Version history', { exact: true }).first().click();
    await page.getByRole('button', { name: /^Restore: Custom LaTeX before regenerating/ }).click();
    await page.getByRole('button', { name: 'Restore version' }).click();
    await expect(editor).toContainText('HAND EDIT MARKER');
  });

  test('the confirmation shows even when the LaTeX panel is closed', async ({ page }) => {
    await editCustomSource(page);
    await page.locator('[data-slot="latex-disclosure"] > summary').click();
    await page.getByRole('button', { name: 'Return to generated mode' }).first().click();
    await expect(confirm(page)).toBeVisible();
  });
});
