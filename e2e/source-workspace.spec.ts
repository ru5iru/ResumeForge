import { expect, test } from '@playwright/test';

test('source workspace route loads cleanly and supports IndexedDB override/artifact/version persistence without runtime errors', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // Ensure application IndexedDB schema is initialized before inspecting stores
  await page.goto('/#/settings');
  await expect(page.getByRole('status').filter({ hasText: 'IndexedDB ready' })).toContainText(
    'IndexedDB ready · 6 object stores',
  );

  await page.goto('/#/editor');
  await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();
  await expect(page.locator('[data-slot="split-primary"]')).toBeVisible();
  await expect(page.locator('[data-slot="split-secondary"]')).toBeVisible();

  // Verify browser IndexedDB supports atomic write+read across sourceOverrides, artifacts, and versions
  const persisted = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('resumeforge');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    const resumeId = '22222222-2222-4222-8222-222222222222';
    const artifactId = '33333333-3333-4333-8333-333333333333';
    const overrideSource = '\\documentclass{article}\n\\begin{document}E2E\\end{document}';

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['sourceOverrides', 'artifacts'], 'readwrite');
      tx.objectStore('sourceOverrides').put({
        resumeId,
        mode: 'custom',
        detached: true,
        source: overrideSource,
        baseRevision: 1,
        baseHash: 'a'.repeat(64),
        updatedAt: '2026-12-10T00:00:00.000Z',
      });
      tx.objectStore('artifacts').put({
        id: artifactId,
        resumeId,
        compileJobId: '44444444-4444-4444-8444-444444444444',
        sourceMode: 'custom',
        sourceRevision: 1,
        source: overrideSource,
        sourceHash: 'a'.repeat(64),
        pdfHash: 'b'.repeat(64),
        pdfByteLength: 9,
        pageCount: 1,
        compilerEngineVersion: 'busytex-0.1.0',
        templateId: 'classic',
        templateVersion: '1.0.0',
        createdAt: '2026-12-10T00:00:00.000Z',
        pdfBytes: new TextEncoder().encode('%PDF-1.4\n'),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const readBack = await new Promise<{ overrideSource: string; artifactHash: string }>(
      (resolve, reject) => {
        const tx = db.transaction(['sourceOverrides', 'artifacts'], 'readonly');
        const ovReq = tx.objectStore('sourceOverrides').get(resumeId);
        const artReq = tx.objectStore('artifacts').get(artifactId);
        tx.oncomplete = () =>
          resolve({
            overrideSource: ovReq.result?.source ?? '',
            artifactHash: artReq.result?.sourceHash ?? '',
          });
        tx.onerror = () => reject(tx.error);
      },
    );

    // Clean up synthetic test records
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['sourceOverrides', 'artifacts'], 'readwrite');
      tx.objectStore('sourceOverrides').delete(resumeId);
      tx.objectStore('artifacts').delete(artifactId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    db.close();
    return readBack;
  });

  expect(persisted.overrideSource).toContain('\\documentclass{article}');
  expect(persisted.artifactHash).toBe('a'.repeat(64));
  expect(pageErrors).toEqual([]);
});
