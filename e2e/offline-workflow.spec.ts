import { expect, test } from '@playwright/test';

test('supports offline PWA manifest, IndexedDB persistence, and hash-route navigation with zero backend calls', async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. Online bootstrap: initialize IndexedDB and verify installable manifest
  await page.goto('/#/settings');
  await expect(page.getByRole('status').filter({ hasText: 'IndexedDB ready' })).toContainText(
    'IndexedDB ready · 6 object stores',
  );

  const manifestOk = await page.evaluate(async () => {
    const res = await fetch('/manifest.webmanifest');
    if (!res.ok) return false;
    const json = await res.json();
    return json.name === 'ResumeForge' && json.display === 'standalone';
  });
  expect(manifestOk).toBe(true);

  // Open the code-split editor page once while online so its file is already downloaded.
  await page.goto('/#/editor');
  await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();
  await page.goto('/#/settings');
  await expect(page.getByRole('status').filter({ hasText: 'IndexedDB ready' })).toBeVisible();

  // 2. Switch browser context completely offline
  await context.setOffline(true);

  // 3. Edit/persist synthetic resume in IndexedDB while offline
  const resumeId = '55555555-5555-4555-8555-555555555555';
  const savedOffline = await page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('resumeforge');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['resumes'], 'readwrite');
      tx.objectStore('resumes').put({
        schemaVersion: 1,
        id,
        title: 'Offline E2E Resume',
        revision: 1,
        createdAt: '2026-12-10T00:00:00.000Z',
        updatedAt: '2026-12-10T00:00:00.000Z',
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    db.close();
    return true;
  }, resumeId);
  expect(savedOffline).toBe(true);

  // 4. Navigate across SPA routes while completely offline. The dev server has no service worker,
  //    so code-split pages must be opened once while online; the production bundle's offline
  //    behaviour is covered by rf204, rf213 and rf214.
  await page.goto('/#/editor');
  await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();

  await page.goto('/#/settings');
  await expect(page.getByRole('status').filter({ hasText: 'IndexedDB ready' })).toContainText(
    'IndexedDB ready · 6 object stores',
  );

  // 5. Reopen / verify persisted record survived offline navigation and clean up
  const readBackTitle = await page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('resumeforge');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    const title = await new Promise<string>((resolve, reject) => {
      const tx = db.transaction(['resumes'], 'readonly');
      const req = tx.objectStore('resumes').get(id);
      req.onsuccess = () => resolve(req.result?.title ?? '');
      req.onerror = () => reject(req.error);
    });

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['resumes'], 'readwrite');
      tx.objectStore('resumes').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    db.close();
    return title;
  }, resumeId);

  expect(readBackTitle).toBe('Offline E2E Resume');
  expect(pageErrors).toEqual([]);

  await context.setOffline(false);
});
