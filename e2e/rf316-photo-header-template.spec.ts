import { expect, test, type Page } from '@playwright/test';

// RF-316: Photo header template (real BusyTeX compile, headshot UI, ATS text order).

const AVATAR_BLUE = [44, 111, 187];

async function makeAvatarPng(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async (blue) => {
    const c = document.createElement('canvas');
    c.width = 500;
    c.height = 500;
    const g = c.getContext('2d')!;
    g.fillStyle = `rgb(${blue.join(',')})`;
    g.fillRect(0, 0, 500, 500);
    g.fillStyle = '#f2d2b6';
    g.beginPath();
    g.arc(250, 200, 90, 0, Math.PI * 2);
    g.fill();
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  }, AVATAR_BLUE);
  return Buffer.from(base64, 'base64');
}

async function compile(page: Page) {
  await page.getByRole('button', { name: 'Compile PDF' }).click();
  await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 90_000 });
  await page.locator('[data-slot="pdf-viewer"] canvas').first().waitFor();
  // pdf.js paints the canvas after the viewer reports the page, so wait for real ink.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>(
          '[data-slot="pdf-viewer"] canvas',
        )!;
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3]! > 0 && data[i]! < 200) return true;
        }
        return false;
      }),
    )
    .toBe(true);
}

/** Bounding box of avatar-blue pixels on the first rendered page, plus corner/centre samples. */
async function samplePhoto(page: Page) {
  return page.evaluate((blue) => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-slot="pdf-viewer"] canvas')!;
    const g = canvas.getContext('2d')!;
    const { width, height } = canvas;
    const data = g.getImageData(0, 0, width, height).data;
    const isBlue = (x: number, y: number) => {
      const i = (y * width + x) * 4;
      return (
        Math.abs(data[i]! - blue[0]!) < 40 &&
        Math.abs(data[i + 1]! - blue[1]!) < 40 &&
        Math.abs(data[i + 2]! - blue[2]!) < 40
      );
    };
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (isBlue(x, y)) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }
    if (maxX < 0) return null;
    const inset = Math.round((maxX - minX) * 0.04);
    return {
      width: maxX - minX,
      height: maxY - minY,
      pageWidth: width,
      topLeftBlue: isBlue(minX + inset, minY + inset),
      centreBlue: isBlue(Math.round((minX + maxX) / 2), minY + inset * 2),
      leftOfPhotoCentreY: minX,
    };
  }, AVATAR_BLUE);
}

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
