import { expect, test } from '@playwright/test';
import { compile, makeAvatarPng, samplePhoto } from './helpers/photoTemplates';

// RF-316: Photo header template (real BusyTeX compile, headshot UI, ATS text order).

test.describe('RF-316: Photo header template', () => {
  test('lists the template, draws a round or square photo, and keeps a clean ATS reading order', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByLabel('Choose headshot file').setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: await makeAvatarPng(page),
    });
    await page.getByRole('button', { name: 'Use this photo' }).click();
    await expect(page.locator('[data-slot="photo-preview"]')).toBeVisible();

    await page.getByRole('link', { name: 'Templates' }).click();
    const card = page.locator('[data-slot="template-card"][data-template-id="photoHeader"]');
    await expect(card).toBeVisible();
    const thumb = card.locator('[data-slot="template-compiled-preview"]');
    await thumb.scrollIntoViewIfNeeded();
    await expect
      .poll(() => thumb.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBe(420);
    await card.getByRole('button', { name: 'Use Photo header' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Applied photoHeader/i }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Open editor' }).first().click();

    await compile(page);
    await expect.poll(async () => (await samplePhoto(page)) !== null).toBe(true);
    const circle = await samplePhoto(page);
    expect(circle).not.toBeNull();
    // Roughly 28 mm square on the page, drawn to the left of nothing and right of the name block.
    expect(Math.abs(circle!.width - circle!.height)).toBeLessThan(8);
    expect(circle!.topLeftBlue).toBe(false); // round crop: the corner is clear
    expect(circle!.centreBlue).toBe(true); // top-centre of the circle still shows background
    expect(circle!.leftOfPhotoCentreY).toBeGreaterThan(circle!.pageWidth * 0.55);

    const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
    await expect(atsPanel).toBeVisible();
    await expect(atsPanel).not.toContainText(/Fail:\s*[1-9]/i);
    await atsPanel.getByRole('button', { name: 'Inspect extracted text' }).click();
    const extracted = await atsPanel
      .locator('[data-slot="ats-extracted-text-inspector"]')
      .innerText();
    let last = -1;
    for (const anchor of ['Jordan Taylor', 'Summary', 'Experience', 'Skills', 'Languages']) {
      const idx = extracted.indexOf(anchor, last + 1);
      expect(idx, `anchor ${anchor} missing or out of order`).toBeGreaterThan(last);
      last = idx;
    }

    // Square shape
    await page
      .getByRole('tab', { name: 'Content' })
      .click()
      .catch(() => undefined);
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Contact' })
      .click();
    await page.getByLabel('Square').click();
    await expect(page.getByText('Saved headshot shape')).toBeVisible();
    await compile(page);
    // The viewer keeps the old page until the new one is painted, so wait for the square corner.
    await expect.poll(async () => (await samplePhoto(page))?.topLeftBlue).toBe(true);
  });

  test('without a photo the header still compiles and shows no image', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await page.locator('[data-template-option="photoHeader"]').click();
    await compile(page);
    expect(await samplePhoto(page)).toBeNull();
  });
});
