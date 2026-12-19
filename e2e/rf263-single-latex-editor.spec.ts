import { expect, test, type Page } from '@playwright/test';

const EDITOR_NAME = 'Custom LaTeX source editor';

async function openSample(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Try a sample resume' }).click();
  await expect(page).toHaveURL(/#\/editor\/.+$/);
}

/** Starts counting editor controls on every mutation and animation frame, before the editor loads. */
async function startCounting(page: Page) {
  await page.addInitScript((name) => {
    const w = window as unknown as { __rf263: { max: number; samples: number } };
    w.__rf263 = { max: 0, samples: 0 };
    const count = () =>
      Array.from(document.querySelectorAll<HTMLElement>('[role="textbox"]')).filter((element) =>
        (element.getAttribute('aria-label') ?? '').includes(name),
      ).length;
    const sample = () => {
      w.__rf263.samples += 1;
      w.__rf263.max = Math.max(w.__rf263.max, count());
    };
    new MutationObserver(sample).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
    });
    const loop = () => {
      sample();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }, EDITOR_NAME);
}

const readCounts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf263: { max: number; samples: number } }).__rf263);

test.describe('RF-263: the LaTeX panel never shows two editor controls', () => {
  test('there is exactly one matching textbox at every moment while the editor loads', async ({
    page,
    context,
  }) => {
    // Slow the CPU down so the gap between CodeMirror mounting and the fallback leaving is wide.
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });

    // Installed before the page loads, so the very first mount of the editor is counted.
    await startCounting(page);
    await openSample(page);
    const workspace = page.locator('[data-slot="editor-source-workspace"]');
    await workspace.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    const editor = workspace.getByRole('textbox', { name: EDITOR_NAME });
    await expect(editor).toHaveCount(1);
    await expect(editor).toBeVisible();
    // Let every remaining frame run so a late duplicate would be counted.
    await page.waitForTimeout(500);
    const counts = await readCounts(page);
    expect(counts.samples).toBeGreaterThan(5);
    expect(counts.max).toBe(1);
  });

  test('typing straight after opening reaches the document, and focus stays in the editor', async ({
    page,
  }) => {
    await openSample(page);
    const workspace = page.locator('[data-slot="editor-source-workspace"]');
    await workspace.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    const editor = workspace.getByRole('textbox', { name: EDITOR_NAME });
    await editor.click();
    await page.keyboard.press('Control+Home');
    await page.keyboard.type('% TYPED EARLY\n');
    await expect(editor).toContainText('TYPED EARLY');
    await expect(editor).toBeFocused();
    await expect(workspace.locator('textarea[role="textbox"]')).toHaveCount(0);
  });

  test('the read-only generated view also has a single textbox', async ({ page }) => {
    await openSample(page);
    const workspace = page.locator('[data-slot="editor-source-workspace"]');
    await expect(workspace.locator('[role="textbox"]')).toHaveCount(1);
  });
});
