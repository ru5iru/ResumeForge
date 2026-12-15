import { expect, test } from '@playwright/test';

test.describe('RF-192: Autosave structured editor changes', () => {
  test('persists edits across section switch, navigation away, and full reload without pressing Save', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Autosave Verification Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    const autosaveStatus = page.locator('[data-slot="editor-autosave-bar"] [data-save-status]');

    // 1. Type in Contact without pressing Save contact, wait for debounced autosave indicator
    await page.getByLabel('Full name', { exact: true }).fill('Autosave Jordan Taylor');
    await expect(autosaveStatus).toHaveAttribute('data-save-status', /dirty|saving|saved/);
    await expect(autosaveStatus).toHaveAttribute('data-save-status', 'saved');

    // 2. Type email and immediately switch to Summary without waiting or clicking Save (tests flush on section switch)
    await page.getByLabel('Email', { exact: true }).fill('autosave.jordan@example.invalid');
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();

    // 3. Type in Summary and immediately navigate away to Dashboard without clicking Save;
    // RF-231 prompts with Save and leave so nothing typed is lost silently.
    await page
      .getByLabel('Summary', { exact: true })
      .fill('Persisted automatically via debounced autosave and navigation flush.');
    await page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Dashboard', exact: true })
      .click();
    const unsavedDialog = page.getByRole('dialog', { name: /You have unsaved changes/i });
    await expect(unsavedDialog).toBeVisible();
    await unsavedDialog.getByRole('button', { name: 'Save and leave' }).click();
    await expect(page).toHaveURL(/#\/$/);
    // The unmount flush is asynchronous: wait until the summary is durably stored before reloading,
    // otherwise a reload that lands mid-write can cut it off (a test-only race; a person cannot reload
    // within milliseconds of navigating).
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              new Promise<boolean>((resolve) => {
                const open = indexedDB.open('resumeforge');
                open.onerror = () => resolve(false);
                open.onsuccess = () => {
                  const db = open.result;
                  const all = db.transaction('resumes', 'readonly').objectStore('resumes').getAll();
                  all.onsuccess = () => {
                    db.close();
                    resolve(
                      (all.result as Array<{ summary?: string }>).some(
                        (r) =>
                          r.summary ===
                          'Persisted automatically via debounced autosave and navigation flush.',
                      ),
                    );
                  };
                  all.onerror = () => {
                    db.close();
                    resolve(false);
                  };
                };
              }),
          ),
        { timeout: 10_000 },
      )
      .toBe(true);

    // 4. Reload browser and reopen the resume; verify every value persisted
    await page.reload();
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await page.waitForURL(/#\/editor\//);

    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue(
      'Autosave Jordan Taylor',
    );
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(
      'autosave.jordan@example.invalid',
    );

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Summary' })
      .click();
    await expect(page.getByLabel('Summary', { exact: true })).toHaveValue(
      'Persisted automatically via debounced autosave and navigation flush.',
    );
  });
});
