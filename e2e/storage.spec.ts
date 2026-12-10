import { expect, test } from '@playwright/test';

test('opens ResumeForge IndexedDB in Chromium with all 6 stores, indexes, and duplicate ID constraints', async ({
  page,
}) => {
  await page.goto('/#/settings');
  await expect(page.getByRole('status').filter({ hasText: 'IndexedDB ready' })).toContainText(
    'IndexedDB ready · 6 object stores',
  );

  const inspection = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('resumeforge');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    const stores = Array.from(db.objectStoreNames).sort();
    const tx = db.transaction(stores, 'readonly');
    const indexes: Record<string, string[]> = {};
    for (const storeName of stores) {
      indexes[storeName] = Array.from(tx.objectStore(storeName).indexNames).sort();
    }

    // Verify duplicate primary key insert throws ConstraintError in real browser IndexedDB
    const dupId = '11111111-1111-4111-8111-111111111119';
    const record = { id: dupId, updatedAt: '2026-12-05T00:00:00.000Z' };

    const addOnce = () =>
      new Promise<void>((resolve, reject) => {
        const writeTx = db.transaction(['resumes'], 'readwrite');
        const addReq = writeTx.objectStore('resumes').add(record);
        addReq.onsuccess = () => resolve();
        addReq.onerror = () => reject(addReq.error);
      });

    await addOnce();
    let duplicateErrorName = '';
    try {
      await addOnce();
    } catch (err) {
      duplicateErrorName = err instanceof DOMException ? err.name : String(err);
    }

    // Clean up test record
    await new Promise<void>((resolve, reject) => {
      const cleanTx = db.transaction(['resumes'], 'readwrite');
      const delReq = cleanTx.objectStore('resumes').delete(dupId);
      delReq.onsuccess = () => resolve();
      delReq.onerror = () => reject(delReq.error);
    });

    db.close();
    return { stores, indexes, duplicateErrorName };
  });

  expect(inspection.stores).toEqual([
    'artifacts',
    'drafts',
    'preferences',
    'resumes',
    'sourceOverrides',
    'versions',
  ]);
  expect(inspection.indexes.resumes).toEqual(['updatedAt']);
  expect(inspection.indexes.versions).toEqual(['[resumeId+createdAt]', 'resumeId']);
  expect(inspection.indexes.artifacts).toEqual(['pdfHash', 'resumeId', 'sourceHash']);
  expect(inspection.duplicateErrorName).toBe('ConstraintError');
});
