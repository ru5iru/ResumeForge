import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// RF-314: headshot control in the Contact section (add, crop, shape, remove, errors, persistence).

async function makePng(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ([w, h]) => {
      const c = document.createElement('canvas');
      c.width = w!;
      c.height = h!;
      const g = c.getContext('2d')!;
      g.fillStyle = '#c0392b';
      g.fillRect(0, 0, w!, h!);
      g.fillStyle = '#2980b9';
      g.fillRect(0, 0, w! / 2, h!);
      const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (const b of bytes) s += String.fromCharCode(b);
      return btoa(s);
    },
    [width, height],
  );
  return Buffer.from(base64, 'base64');
}

async function openContact(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  await expect(page.locator('[data-slot="photo-panel"]')).toBeVisible();
}

test.describe('RF-314: headshot control', () => {
  test('is off by default and shows the ATS note', async ({ page }) => {
    await openContact(page);
    await expect(page.locator('[data-slot="photo-preview"]')).toHaveCount(0);
    await expect(page.locator('[data-slot="photo-ats-note"]')).toContainText(
      'applicant tracking systems',
    );
    await expect(page.getByRole('button', { name: 'Choose photo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove photo' })).toHaveCount(0);
  });

  test('adds a cropped photo, keeps it after reload and unrelated saves, then removes it', async ({
    page,
  }) => {
    await openContact(page);
    const png = await makePng(page, 600, 400);
    await page
      .getByLabel('Choose headshot file')
      .setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByRole('img', { name: 'Crop preview of your headshot' })).toBeVisible();
    await page.getByRole('slider', { name: 'Zoom' }).fill('2');
    await page.getByRole('slider', { name: 'Move left or right' }).fill('-1');
    await page.getByLabel('Description for screen readers (optional)').fill('Smiling person');
    await page.getByRole('button', { name: 'Use this photo' }).click();

    const preview = page.locator('[data-slot="photo-preview"]');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('alt', 'Smiling person');
    await expect(page.getByText('Saved headshot')).toBeVisible();

    // The left half is blue; zoom 2 with the view moved fully left keeps the crop inside it.
    const centre = await preview.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      return { w: img.naturalWidth, px: Array.from(g.getImageData(300, 200, 1, 1).data) };
    });
    expect(centre.w).toBe(400);
    expect(centre.px[2]).toBeGreaterThan(centre.px[0]!);

    await page.getByLabel('Square').click();
    await expect(page.getByText('Saved headshot shape')).toBeVisible();
    await expect(page.getByLabel('Square')).toBeChecked();

    // An unrelated save keeps the photo.
    await page.getByLabel('Full name').fill('Photo Tester');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByText('Saved contact')).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-slot="photo-preview"]')).toBeVisible();
    await expect(page.getByLabel('Square')).toBeChecked();

    await page.getByRole('button', { name: 'Remove photo' }).click();
    await expect(page.getByText('Removed headshot')).toBeVisible();
    await page.reload();
    await expect(page.locator('[data-slot="photo-preview"]')).toHaveCount(0);
  });

  test('explains wrong file types and unreadable images, and allows cancel', async ({ page }) => {
    await openContact(page);
    const input = page.getByLabel('Choose headshot file');
    await input.setInputFiles({
      name: 'cv.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
    });
    await expect(page.getByRole('alert')).toContainText('JPEG, PNG or WebP');

    await input.setInputFiles({
      name: 'broken.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByRole('alert')).toContainText('could not be read');

    const png = await makePng(page, 300, 300);
    await input.setInputFiles({ name: 'ok.png', mimeType: 'image/png', buffer: png });
    await page.locator('[data-slot="photo-panel"]').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('[data-slot="photo-crop"]')).toHaveCount(0);
    await expect(page.locator('[data-slot="photo-preview"]')).toHaveCount(0);
  });

  test('can be driven with the keyboard', async ({ page }) => {
    await openContact(page);
    await page.getByRole('button', { name: 'Choose photo' }).focus();
    await expect(page.getByRole('button', { name: 'Choose photo' })).toBeFocused();
    const png = await makePng(page, 300, 300);
    await page
      .getByLabel('Choose headshot file')
      .setInputFiles({ name: 'ok.png', mimeType: 'image/png', buffer: png });
    const zoom = page.getByRole('slider', { name: 'Zoom' });
    await zoom.focus();
    await page.keyboard.press('ArrowRight');
    expect(Number(await zoom.inputValue())).toBeGreaterThan(1);
    await page.getByRole('button', { name: 'Use this photo' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-slot="photo-preview"]')).toBeVisible();
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`has no axe violations and no overflow at 390 px (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ colorScheme: scheme });
      await openContact(page);
      const png = await makePng(page, 300, 300);
      await page
        .getByLabel('Choose headshot file')
        .setInputFiles({ name: 'ok.png', mimeType: 'image/png', buffer: png });
      await page.waitForTimeout(600);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.getByRole('button', { name: 'Use this photo' }).click();
      await expect(page.locator('[data-slot="photo-preview"]')).toBeVisible();
      await page.waitForTimeout(600);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
