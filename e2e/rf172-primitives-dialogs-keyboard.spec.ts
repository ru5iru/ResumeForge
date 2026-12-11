import { expect, test } from '@playwright/test';

test.describe('RF-172: Shared UI Primitives and Dialogs interaction & keyboard suite', () => {
  test('Dialog supports keyboard Space/Enter open, header Close button, backdrop click, Escape close, and focus restoration', async ({
    page,
  }) => {
    await page.goto('/#/');

    const trigger = page.getByRole('button', { name: 'New resume dialog' });
    await trigger.focus();
    await page.keyboard.press('Space');

    const dialog = page.getByRole('dialog', { name: 'Create draft title' });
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

    // Reopen -> submit whitespace-only input -> verify aria-invalid & error alert, then Escape closes
    await page.keyboard.press('Enter');
    const input = page.getByLabel('Resume title');
    await input.fill('   ');
    await page.getByRole('button', { name: 'Save title' }).click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAttribute('aria-describedby', /.+/);
    await expect(page.getByRole('alert')).toContainText('Enter a resume title before continuing.');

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
    const mobilePrimaryBox = await primary.boundingBox();
    const mobileSecondaryBox = await secondary.boundingBox();
    expect(mobilePrimaryBox).not.toBeNull();
    expect(mobileSecondaryBox).not.toBeNull();
    if (mobilePrimaryBox && mobileSecondaryBox) {
      expect(mobileSecondaryBox.y).toBeGreaterThanOrEqual(
        mobilePrimaryBox.y + mobilePrimaryBox.height - 2,
      );
    }
  });
});
