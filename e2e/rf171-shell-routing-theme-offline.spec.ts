import { expect, test } from '@playwright/test';

test.describe('RF-171: App Shell, Routing, Navigation, Theme Switcher, and Offline Bar', () => {
  test('exercises every nav link, brand link, active state, landmarks, skip link, and unknown-hash 404 recovery', async ({
    page,
  }) => {
    await page.goto('/#/');

    // Verify landmarks
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
    await expect(page.locator('main#main-content')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();

    // Skip-to-main-content link focuses #main-content
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await skipLink.focus();
    await skipLink.click();
    await expect(page.locator('#main-content')).toBeFocused();

    // Click every primary nav link and verify route + active aria-current="page"
    const navExpectations = [
      { label: 'Create', url: /#\/create$/, heading: /Create|Import/i },
      { label: 'Editor', url: /#\/editor$/, heading: /Resume editor/i },
      { label: 'Templates', url: /#\/templates$/, heading: /Templates/i },
      { label: 'Settings', url: /#\/settings$/, heading: /Settings/i },
      { label: 'Dashboard', url: /#\/$/, heading: /ResumeForge|Dashboard|Your resumes/i },
    ];

    for (const item of navExpectations) {
      const link = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', {
        name: item.label,
        exact: true,
      });
      await link.click();
      await expect(page).toHaveURL(item.url);
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }

    // Navigate away and click brand link back to Dashboard
    await page.goto('/#/settings');
    await page.getByRole('link', { name: 'ResumeForge' }).click();
    await expect(page).toHaveURL(/#\/$/);

    // Unknown hash route renders NotFoundPage and Back to Dashboard recovers cleanly
    await page.goto('/#/nonexistent-route-rf171');
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to Dashboard' }).click();
    await expect(page).toHaveURL(/#\/$/);
  });

  test('cycles Light/Dark/System theme toggle, updates data-theme & computed styles, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/#/');
    const toggle = page.locator('[data-slot="theme-toggle"]');

    // Starts at System (no data-theme attribute)
    await expect(toggle).toContainText('Theme: System');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBeUndefined();

    // Click 1 -> Light
    await toggle.click();
    await expect(toggle).toContainText('Theme: Light');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    // Click 2 -> Dark
    await toggle.click();
    await expect(toggle).toContainText('Theme: Dark');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).not.toBe(lightBg);

    // Reload and verify Dark preference persists
    await page.reload();
    await expect(page.locator('[data-slot="theme-toggle"]')).toContainText('Theme: Dark');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');

    // Click 3 -> back to System
    await page.locator('[data-slot="theme-toggle"]').click();
    await expect(page.locator('[data-slot="theme-toggle"]')).toContainText('Theme: System');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBeUndefined();
  });

  test('mobile menu toggle opens/closes primary nav and OfflineReadinessIndicator reflects online/offline transitions', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/');

    const menuButton = page.getByRole('button', { name: 'Menu' });
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await menuButton.click();
    await expect(page.getByRole('button', { name: 'Close menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(page.locator('#primary-nav')).toBeVisible();

    // Clicking a nav link closes the mobile menu
    await page.locator('#primary-nav').getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/#\/settings$/);
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    // OfflineReadinessIndicator reflects live network transitions
    await page.goto('/#/');
    const indicator = page.locator('[data-slot="offline-readiness-indicator"]');
    await expect(indicator).toHaveAttribute('data-online', 'true');

    await context.setOffline(true);
    await expect(indicator).toHaveAttribute('data-online', 'false');

    await context.setOffline(false);
    await expect(indicator).toHaveAttribute('data-online', 'true');
  });
});
