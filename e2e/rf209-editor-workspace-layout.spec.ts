import { expect, test, type Page } from '@playwright/test';

async function createResume(page: Page, title: string): Promise<void> {
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
  await expect(page.getByLabel('Full name', { exact: true })).toBeVisible();
}

test.describe('RF-209: editor workspace layout', () => {
  test('desktop: Content and Design tabs, keyboard navigation, preview stays in view while scrolling', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await createResume(page, 'RF209 Desktop');

    const tabs = page.getByRole('tablist', { name: 'Editor views' });
    await expect(tabs.getByRole('tab', { name: 'Content' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(tabs.getByRole('tab', { name: 'Design' })).toBeVisible();
    // The Preview tab only exists for narrow screens
    await expect(tabs.getByRole('tab', { name: 'Preview' })).toBeHidden();

    // Content is shown, Design controls are not; the preview is visible beside them
    await expect(page.getByLabel('Full name', { exact: true })).toBeVisible();
    await expect(page.locator('[data-slot="formatting-settings-form"]')).toBeHidden();
    await expect(page.locator('[data-slot="editor-preview-workspace"]')).toBeVisible();

    // Keyboard: ArrowRight moves to Design and selects it; ArrowLeft returns
    await tabs.getByRole('tab', { name: 'Content' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.getByRole('tab', { name: 'Design' })).toBeFocused();
    await expect(tabs.getByRole('tab', { name: 'Design' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('[data-slot="formatting-settings-form"]')).toBeVisible();
    await expect(page.getByLabel('Full name', { exact: true })).toBeHidden();
    await expect(page.locator('[data-slot="editor-preview-workspace"]')).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByLabel('Full name', { exact: true })).toBeVisible();

    // Unsaved Design input survives switching tabs
    await tabs.getByRole('tab', { name: 'Design' }).click();
    await page.getByLabel('Margins (mm)').fill('17');
    await tabs.getByRole('tab', { name: 'Content' }).click();
    await tabs.getByRole('tab', { name: 'Design' }).click();
    await expect(page.getByLabel('Margins (mm)')).toHaveValue('17');
    await tabs.getByRole('tab', { name: 'Content' }).click();

    // Preview stays visible while the page scrolls (sticky)
    await page.evaluate(() => {
      const filler = document.createElement('div');
      filler.style.height = '2500px';
      document.querySelector('[data-slot="editor-form-area"]')?.appendChild(filler);
    });
    await page.evaluate(() => window.scrollTo(0, 1200));
    const box = await page.locator('[data-slot="split-secondary"]').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeLessThan(120);
    await expect(page.getByRole('button', { name: 'Compile PDF' })).toBeInViewport();
  });

  test('ATS check and LaTeX source panels can be collapsed and reopened', async ({ page }) => {
    await createResume(page, 'RF209 Collapsible');
    for (const slot of ['ats-disclosure', 'latex-disclosure']) {
      const panel = page.locator(`[data-slot="${slot}"]`);
      await expect(panel).toHaveJSProperty('open', true);
      await panel.locator('summary').click();
      await expect(panel).toHaveJSProperty('open', false);
      await panel.locator('summary').click();
      await expect(panel).toHaveJSProperty('open', true);
    }
    await expect(page.locator('[data-slot="latex-code-editor"]')).toBeVisible();
  });

  test('mobile 390 px: three tabs, one view at a time, full section names, no sideways scroll', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await createResume(page, 'RF209 Mobile');

    const tabs = page.getByRole('tablist', { name: 'Editor views' });
    await expect(tabs.getByRole('tab')).toHaveText(['Content', 'Design', 'Preview']);
    await expect(page.locator('[data-slot="editor-preview-workspace"]')).toBeHidden();

    // Every section name is shown in full and fits the screen
    const navButtons = page.locator('[data-slot="editor-section-nav"] button');
    const count = await navButtons.count();
    expect(count).toBeGreaterThanOrEqual(10);
    for (let i = 0; i < count; i++) {
      const fits = await navButtons.nth(i).evaluate((el) => {
        const label = el.querySelector('span');
        return (
          !!label &&
          label.scrollWidth <= label.clientWidth + 1 &&
          el.getBoundingClientRect().right <= window.innerWidth
        );
      });
      expect(fits, `section button ${i} is cut off`).toBe(true);
    }
    const noSidewaysScroll = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(noSidewaysScroll).toBe(true);

    await tabs.getByRole('tab', { name: 'Design' }).click();
    await expect(page.locator('[data-slot="formatting-settings-form"]')).toBeVisible();
    await expect(page.getByLabel('Full name', { exact: true })).toBeHidden();

    await tabs.getByRole('tab', { name: 'Preview' }).click();
    await expect(page.locator('[data-slot="editor-preview-workspace"]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Compile PDF' })).toBeVisible();
    await expect(page.locator('[data-slot="formatting-settings-form"]')).toBeHidden();
    await expect(page.locator('[data-slot="editor-form-area"]')).toBeHidden();

    await tabs.getByRole('tab', { name: 'Content' }).click();
    await expect(page.getByLabel('Full name', { exact: true })).toBeVisible();
  });

  test('preview refreshes by itself after a compile, and not when switched off', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await createResume(page, 'RF209 Auto Refresh');
    await page.getByLabel('Full name', { exact: true }).fill('Auto Refresh');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved/i }).first()).toBeVisible();

    // Nothing compiles until the person asks once
    await page.waitForTimeout(2_500);
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeDisabled();

    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 90_000 });
    await expect(page.locator('[data-slot="outdated-preview-banner"]')).toHaveCount(0);

    // A saved change refreshes the preview without clicking Compile again
    await page.getByLabel('Location', { exact: true }).fill('Colombo');
    await expect(page.locator('[data-slot="outdated-preview-banner"]')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('[data-slot="outdated-preview-banner"]')).toHaveCount(0, {
      timeout: 90_000,
    });
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled();

    // Switched off: the preview is allowed to go stale
    await page.getByLabel('Refresh the preview automatically after changes are saved').uncheck();
    await page.getByLabel('Location', { exact: true }).fill('Kandy');
    await expect(page.locator('[data-slot="outdated-preview-banner"]')).toBeVisible({
      timeout: 15_000,
    });
    await page.waitForTimeout(4_000);
    await expect(page.locator('[data-slot="outdated-preview-banner"]')).toBeVisible();
  });
});
