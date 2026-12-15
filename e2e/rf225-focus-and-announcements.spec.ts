import { expect, test } from '@playwright/test';

test.describe('RF-225: Focus management and live-region announcements', () => {
  test('focuses the page h1 on route change, announces navigation and save status, and preserves visible focus rings', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1, name: 'ResumeForge' })).toBeVisible();

    // Navigate via Primary nav across routes and verify focus moves to each new h1
    for (const [linkName, expectedHeading] of [
      ['Create', 'Create resume'],
      ['Import', 'Import a resume'],
      ['Templates', 'Templates'],
      ['Settings', 'Settings'],
    ] as const) {
      await page
        .getByRole('navigation', { name: 'Primary' })
        .getByRole('link', { name: linkName })
        .click();
      const heading = page.getByRole('heading', { level: 1, name: expectedHeading });
      await expect(heading).toBeVisible();
      await expect(heading).toBeFocused();
      await expect(page.locator('[data-slot="route-announcer"]')).toContainText(
        `Navigated to ${expectedHeading}`,
      );
    }

    // Create a resume and verify save result is announced via the live region
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Create' })
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Create resume' })).toBeFocused();

    // Tab moves logically into the form input with a visible focus ring
    await page.keyboard.press('Tab');
    const activeOutline = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return null;
      const style = window.getComputedStyle(el);
      return {
        tag: el.tagName,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    expect(activeOutline).not.toBeNull();
    expect(activeOutline?.outlineStyle).not.toBe('none');

    await page.locator('#create-resume-title').fill('RF-225 Focus Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.locator('#main-content h1')).toBeFocused();

    await page.getByLabel('Full name', { exact: true }).fill('Katherine Johnson');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.locator('[data-slot="autosave-live-announcer"]')).toHaveText(
      'Changes saved locally.',
    );
  });
});
