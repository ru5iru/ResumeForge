import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-185: Error Boundary, Full-Workflow Offline Painted PDF, Privacy/CSP, and Responsive', () => {
  test('ErrorBoundary recovers cleanly without exposing synthetic PII in error output', async ({
    page,
  }) => {
    await page.goto('/#/settings?simulateError=1');
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    await expect(alert).not.toContainText('synthetic-pii@example.invalid');
    await expect(alert).not.toContainText('555-0199');
  });

  test('completes full offline workflow (edit -> painted PDF canvas -> ATS -> .pdf & .tex export) with zero third-party network requests', async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);
    const externalRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('data:') || url.startsWith('blob:')) return;
      const origin = new URL(url).origin;
      if (!origin.startsWith('http://127.0.0.1:')) {
        externalRequests.push(url);
      }
    });

    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-185 Offline Full Journey');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Warm compiler/PDF.js chunks while online, then go completely offline
    // A name gives the first page text, so the dev server serves text rendering while online.
    await page.getByLabel('Full name', { exact: true }).fill('Warm Up');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const canvas = page.locator('[data-slot="pdf-page-canvas"]');
    await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 90_000 });

    await context.setOffline(true);

    // Edit offline
    await page.getByLabel('Full name', { exact: true }).fill('Hedy Lamarr');
    await page.getByLabel('Email', { exact: true }).fill('hedy@example.com');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // Compile offline -> verify real painted ink pixels on canvas
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({ timeout: 45_000 });
    await expect(canvas).toHaveAttribute('data-rendered', 'true');
    const nonWhitePixels = await page.evaluate(() => {
      const el = document.querySelector<HTMLCanvasElement>('[data-slot="pdf-page-canvas"]');
      if (!el || el.width === 0 || el.height === 0) return 0;
      const ctx = el.getContext('2d');
      if (!ctx) return 0;
      const { data } = ctx.getImageData(0, 0, el.width, el.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if ((data[i + 3] ?? 0) > 0 && ((data[i] ?? 255) < 245 || (data[i + 1] ?? 255) < 245)) {
          count += 1;
        }
      }
      return count;
    });
    expect(nonWhitePixels).toBeGreaterThan(200);

    // Verify ATS validation panel updated offline
    await expect(page.locator('[data-slot="ats-validation-panel"]')).toBeVisible();

    // Export both .pdf and .tex offline
    const pdfDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export PDF' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
    const pdfPath = await (await pdfDownloadPromise).path();
    expect(readFileSync(pdfPath!).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const texDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
    const texPath = await (await texDownloadPromise).path();
    expect(readFileSync(texPath!, 'utf8')).toContain('Hedy Lamarr');

    expect(externalRequests).toEqual([]);
    await context.setOffline(false);
  });
});
