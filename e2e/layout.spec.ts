import { expect, test } from '@playwright/test';

test('supports keyboard skip link and navigation without corrupting hash route', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/create');
  // Wait for the app to be fully loaded so a late dev-server reload cannot steal keyboard focus
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // First Tab lands on the skip link; Enter focuses main content without changing hash route
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page).toHaveURL(/#\/create$/);

  // Keyboard navigation to Editor via primary nav
  const editorLink = page
    .getByRole('navigation', { name: 'Primary' })
    .getByRole('link', { name: 'Editor' });
  await editorLink.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/editor$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();
});

test('renders side-by-side split pane on desktop and stacked layout with collapsible nav on narrow screens', async ({
  page,
}) => {
  // Desktop split check (1280x800)
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#/editor');

  const primary = page.locator('[data-slot="split-primary"]');
  const secondary = page.locator('[data-slot="split-secondary"]');
  await expect(primary).toBeVisible();
  await expect(secondary).toBeVisible();

  const desktopPrimaryBox = await primary.boundingBox();
  const desktopSecondaryBox = await secondary.boundingBox();
  expect(desktopPrimaryBox).not.toBeNull();
  expect(desktopSecondaryBox).not.toBeNull();
  expect(desktopSecondaryBox!.x).toBeGreaterThan(desktopPrimaryBox!.x);
  expect(Math.abs(desktopSecondaryBox!.y - desktopPrimaryBox!.y)).toBeLessThan(10);

  const desktopOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(desktopOverflow).toBe(false);

  // Narrow-screen check (375x812)
  await page.setViewportSize({ width: 375, height: 812 });
  const menuButton = page.getByRole('button', { name: 'Menu' });
  await expect(menuButton).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');

  // Toggle mobile nav open and navigate
  await menuButton.click();
  await expect(page.getByRole('button', { name: 'Close menu' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await page
    .getByRole('navigation', { name: 'Primary' })
    .getByRole('link', { name: 'Templates' })
    .click();
  await expect(page).toHaveURL(/#\/templates$/);
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );

  // Verify split panes stack vertically on narrow screen with zero horizontal overflow
  await page.goto('/#/editor');
  // RF-209: on narrow screens one view is shown at a time; the Preview tab swaps the editor for the preview
  const mobilePrimaryBox = await primary.boundingBox();
  expect(mobilePrimaryBox).not.toBeNull();
  await expect(secondary).toBeHidden();
  await page.getByRole('tab', { name: 'Preview' }).click();
  await expect(primary).toBeHidden();
  const mobileSecondaryBox = await secondary.boundingBox();
  expect(mobileSecondaryBox).not.toBeNull();
  expect(Math.abs(mobileSecondaryBox!.x - mobilePrimaryBox!.x)).toBeLessThan(10);

  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(mobileOverflow).toBe(false);
});
