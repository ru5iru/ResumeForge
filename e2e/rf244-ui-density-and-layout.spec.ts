import { expect, test } from '@playwright/test';
import { TEMPLATE_IDS } from '../src/modules/core/layout';

test.describe('RF-244: Phase 21 visual density, header hierarchy, and workspace layout', () => {
  test('desktop 1440x900: right-aligned theme toggle, proportional routes, above-the-fold editor & PDF preview, zero technical clutter', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#/');

    // 1. Header hierarchy: single-row bar with Theme toggle to the right of Primary nav
    const header = page.locator('header').first();
    const nav = page.getByRole('navigation', { name: 'Primary' });
    const themeToggle = page.locator('[data-slot="theme-toggle"]');
    await expect(header).toBeVisible();
    await expect(nav).toBeVisible();
    await expect(themeToggle).toBeVisible();

    const headerBox = await header.boundingBox();
    const navBox = await nav.boundingBox();
    const themeBox = await themeToggle.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(themeBox).not.toBeNull();
    expect(headerBox!.height).toBeLessThanOrEqual(64);
    expect(themeBox!.x).toBeGreaterThan(navBox!.x + navBox!.width);

    // 2. Create route: proportionally narrowed card (max-w-xl <= 620px)
    await page.goto('/#/create');
    await expect(page.locator('#create-resume-title')).toBeVisible();
    const createSectionBox = await page.locator('main section').first().boundingBox();
    expect(createSectionBox).not.toBeNull();
    expect(createSectionBox!.width).toBeLessThanOrEqual(620);

    // 3. Templates route: 4 cards side-by-side in first row on 1440px, zero v1.0.0/pdflatex clutter
    await page.goto('/#/templates');
    await expect(page.getByRole('heading', { level: 1, name: 'Templates' })).toBeVisible();
    const templateCards = page.locator('[data-slot="template-card"]');
    await expect(templateCards).toHaveCount(TEMPLATE_IDS.length);
    const firstCardBox = await templateCards.nth(0).boundingBox();
    const fourthCardBox = await templateCards.nth(3).boundingBox();
    expect(firstCardBox).not.toBeNull();
    expect(fourthCardBox).not.toBeNull();
    expect(Math.abs(firstCardBox!.y - fourthCardBox!.y)).toBeLessThanOrEqual(4);
    await expect(page.locator('main')).not.toContainText(/v\d+\.\d+\.\d+\s*·\s*pdflatex/i);

    // 4. Open sample resume into Editor and verify compact chrome + above-the-fold inputs & PDF
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\//);

    const fullNameInput = page.getByLabel('Full name');
    await expect(fullNameInput).toBeVisible();
    const fullNameBox = await fullNameInput.boundingBox();
    expect(fullNameBox).not.toBeNull();
    expect(fullNameBox!.y + fullNameBox!.height).toBeLessThan(900);

    // Preview pane has zero technical metadata clutter
    await expect(page.locator('main')).not.toContainText(/v\d+\.\d+\.\d+\s*·\s*pdflatex/i);

    // Compile PDF and verify canvas starts well above the fold and Fit width has no [0] badge
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const pdfCanvas = page.locator('canvas').first();
    await expect(pdfCanvas).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(async () => (await pdfCanvas.boundingBox())?.height ?? 0, { timeout: 30_000 })
      .toBeGreaterThan(200);
    const canvasBox = await pdfCanvas.boundingBox();
    expect(canvasBox).not.toBeNull();
    expect(canvasBox!.y).toBeLessThan(520);
    expect(canvasBox!.height).toBeGreaterThan(200);

    const fitWidthBtn = page.getByRole('button', { name: 'Fit width' });
    await expect(fitWidthBtn).toBeVisible();
    await expect(fitWidthBtn).toHaveText('Fit width');
  });

  test('mobile 390x844: single-row header, zero horizontal overflow, and zero sticky-button overlap', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/');

    const header = page.locator('header').first();
    await expect(header).toBeVisible();
    const headerBox = await header.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(headerBox!.height).toBeLessThanOrEqual(64);

    const dashboardOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(dashboardOverflow).toBeLessThanOrEqual(1);

    // Open sample resume in mobile editor
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\//);
    await expect(page.getByLabel('Full name')).toBeVisible();

    const editorOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(editorOverflow).toBeLessThanOrEqual(1);

    // Mobile sticky Preview PDF button must not overlap the mode tabs
    const previewJumpBtn = page.getByRole('button', { name: 'Preview PDF' });
    await expect(previewJumpBtn).toBeVisible();
    const modeTabs = page.getByRole('tablist', { name: 'Editor view' });
    const jumpBox = await previewJumpBtn.boundingBox();
    const tabsBox = await modeTabs.boundingBox();
    expect(jumpBox).not.toBeNull();
    expect(tabsBox).not.toBeNull();
    expect(jumpBox!.y).toBeGreaterThanOrEqual(tabsBox!.y + tabsBox!.height);
  });
});
