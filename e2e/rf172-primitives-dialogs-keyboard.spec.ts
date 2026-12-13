import { expect, test } from '@playwright/test';

test.describe('RF-172: Shared UI Primitives and Dialogs interaction & keyboard suite', () => {
  test('Dialog supports keyboard Space/Enter open, header Close button, backdrop click, Escape close, and focus restoration', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-172 Dialog Fixture');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    await page.goto('/#/');
    const trigger = page.getByRole('button', { name: 'Delete RF-172 Dialog Fixture' });
    await trigger.focus();
    await page.keyboard.press('Space');

    const dialog = page.getByRole('dialog', { name: 'Delete resume?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-labelledby', /.+/);
    await expect(dialog).toHaveAttribute('aria-describedby', /.+/);

    // Close via header "Close dialog" button -> focus returns to trigger
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    // Reopen via Enter -> close via backdrop click (outside dialog box) -> focus returns to trigger
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      await page.mouse.click(Math.max(2, box.x - 10), Math.max(2, box.y - 10));
    }
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    // Reopen -> Escape closes -> focus returns to trigger
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('SplitPane renders side-by-side on desktop (1440px) and stacked on mobile (390px) with disabled Button guards', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-172 SplitPane Fixture');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    const primary = page.locator('[data-slot="split-primary"]');
    const secondary = page.locator('[data-slot="split-secondary"]');
    await expect(primary).toBeVisible();
    await expect(secondary).toBeVisible();

    const desktopPrimaryBox = await primary.boundingBox();
    const desktopSecondaryBox = await secondary.boundingBox();
    expect(desktopPrimaryBox).not.toBeNull();
    expect(desktopSecondaryBox).not.toBeNull();
    if (desktopPrimaryBox && desktopSecondaryBox) {
      expect(desktopSecondaryBox.x).toBeGreaterThan(desktopPrimaryBox.x + 100);
    }

    // Disabled buttons on preview pane before compile
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeDisabled();

    // Mobile viewport stacks SplitPane vertically
    await page.setViewportSize({ width: 390, height: 844 });
    // RF-209: narrow screens show one view at a time; the Preview tab swaps the editor for the preview
    const mobilePrimaryBox = await primary.boundingBox();
    expect(mobilePrimaryBox).not.toBeNull();
    await expect(secondary).toBeHidden();
    await page.getByRole('tab', { name: 'Preview' }).click();
    await expect(primary).toBeHidden();
    const mobileSecondaryBox = await secondary.boundingBox();
    expect(mobileSecondaryBox).not.toBeNull();
    if (mobilePrimaryBox && mobileSecondaryBox) {
      expect(Math.abs(mobileSecondaryBox.x - mobilePrimaryBox.x)).toBeLessThan(10);
    }
  });
});
