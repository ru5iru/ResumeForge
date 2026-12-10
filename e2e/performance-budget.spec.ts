import { expect, test } from '@playwright/test';

const MAX_COLD_SHELL_LOAD_MS = 5000;
const MAX_JS_HEAP_USED_MB = 256;

test('cold shell load time and Chromium JS heap usage stay within performance budgets', async ({
  page,
}) => {
  const startMs = Date.now();
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const coldLoadMs = Date.now() - startMs;

  expect(coldLoadMs).toBeLessThanOrEqual(MAX_COLD_SHELL_LOAD_MS);

  const heapMb = await page.evaluate(() => {
    const perf = performance as Performance & {
      memory?: { usedJSHeapSize: number };
    };
    if (!perf.memory) {
      return null;
    }
    return perf.memory.usedJSHeapSize / (1024 * 1024);
  });

  if (heapMb !== null) {
    expect(heapMb).toBeLessThanOrEqual(MAX_JS_HEAP_USED_MB);
  }
});
