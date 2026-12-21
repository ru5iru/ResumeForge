import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('RF-303: workbench space and Create page', () => {
  test('Create page is two columns on desktop, applies the starter template and has no axe violations', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/create');
    const blank = page.locator('[data-slot="create-blank-card"]');
    const quick = page.locator('[data-slot="create-quick-start"]');
    await expect(blank).toBeVisible();
    await expect(quick.getByRole('button', { name: 'Try a sample resume' })).toBeVisible();
    await expect(quick.getByRole('link', { name: 'Import a resume' })).toBeVisible();
    const b = await blank.boundingBox();
    const q = await quick.boundingBox();
    expect(b && q && q.x > b.x + b.width - 1).toBe(true);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await page.getByLabel('Resume title').fill('Starter Template Resume');
    await page.getByRole('radio', { name: 'Compact' }).check();
    await expect(page.locator('[data-slot="create-template-preview"]')).toContainText('Compact');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await expect(page.locator('[data-template-option="compact"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('Create page has no horizontal overflow at 390 px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/create');
    await expect(page.locator('[data-slot="create-blank-card"]')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('editor Export menu opens, closes on Escape and the checklist strip stays slim', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/create');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    const menu = page.locator('[data-slot="editor-export-menu"]');
    const trigger = menu.getByRole('button', { name: 'Export', exact: true });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: /^Export backup/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download plain text' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Export latest draft (JSON)' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();

    const checklist = page.locator('[data-slot="first-resume-checklist"]');
    await expect(checklist).toBeVisible();
    await expect(checklist.getByRole('button', { name: 'Try a sample resume' })).toHaveCount(0);
    const tabs = page.getByRole('tab', { name: 'Content' });
    const box = await tabs.boundingBox();
    expect(box?.y ?? 9999).toBeLessThan(200);
  });
});
