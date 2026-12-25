import { expect, test, type Page } from '@playwright/test';
import { compile } from './helpers/photoTemplates';

// RF-319: Executive and Creative templates (real BusyTeX compile, accent, ATS reading order).

async function openSample(page: Page, template: 'executive' | 'creative', accent: string) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
  await page
    .locator('[data-slot="inline-template-selector"]')
    .locator(`[data-template-option="${template}"]`)
    .click();
  await page.getByRole('tab', { name: 'Design' }).click();
  const formatting = page.locator('[data-slot="formatting-settings-form"]');
  await formatting.getByLabel('Accent colour').selectOption(accent);
  await formatting.getByRole('button', { name: 'Save formatting' }).click();
  await expect(page.getByText('Saved formatting settings')).toBeVisible();
  await page.getByRole('tab', { name: 'Content' }).click();
  await compile(page);
}

/** Colour of the first non-white pixel in a column near the right edge of page 1, scanning down. */
async function firstInkAtRight(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-slot="pdf-viewer"] canvas')!;
    const { width, height } = canvas;
    const x = Math.round(width * 0.9);
    const data = canvas.getContext('2d')!.getImageData(x, 0, 1, Math.round(height * 0.4)).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! > 0 && (data[i]! < 235 || data[i + 1]! < 235 || data[i + 2]! < 235)) {
        return [data[i]!, data[i + 1]!, data[i + 2]!];
      }
    }
    return null;
  });
}

async function expectCleanAts(page: Page, anchors: string[]) {
  const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
  await expect(atsPanel).toBeVisible();
  await atsPanel.getByRole('button', { name: 'Inspect extracted text' }).click();
  const extracted = await atsPanel
    .locator('[data-slot="ats-extracted-text-inspector"]')
    .innerText();
  let last = -1;
  for (const anchor of anchors) {
    const idx = extracted.toUpperCase().indexOf(anchor.toUpperCase(), last + 1);
    expect(idx, `anchor ${anchor} missing or out of order`).toBeGreaterThan(last);
    last = idx;
  }
  await expect(atsPanel).not.toContainText(/Fail:\s*[1-9]/i);
}

test.describe('RF-319: Executive and Creative templates', () => {
  test('Executive compiles with a navy accent, serif text and a clean ATS reading order', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openSample(page, 'executive', 'navy');
    await expectCleanAts(page, ['Jordan Taylor', 'Summary', 'Experience', 'Skills']);
  });

  test('Creative shows a navy band with the name in it and a clean ATS reading order', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await openSample(page, 'creative', 'navy');
    await expect
      .poll(async () => {
        const c = await firstInkAtRight(page);
        return c !== null && Math.max(...c) < 120 && c[2]! > c[0]! + 20;
      })
      .toBe(true);
    await expectCleanAts(page, ['Jordan Taylor', 'Summary', 'Experience', 'Skills']);
  });

  test('Creative with no accent uses a near-black band', async ({ page }) => {
    test.setTimeout(240_000);
    await openSample(page, 'creative', 'none');
    await expect
      .poll(async () => {
        const c = await firstInkAtRight(page);
        return c !== null && Math.max(...c) < 60;
      })
      .toBe(true);
  });
});
