import { expect, test } from '@playwright/test';

test.describe('RF-228: Human worst-case sign-off scenarios', () => {
  test('surfaces quota-full warning and keeps local draft export working when browser storage is nearly full', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'storage', {
        configurable: true,
        value: {
          estimate: async () => ({
            usage: 95 * 1024 * 1024,
            quota: 100 * 1024 * 1024,
          }),
          persisted: async () => false,
          persist: async () => false,
        },
      });
    });

    // Settings surfaces the 95% storage usage clearly
    await page.goto('/#/settings');
    await expect(page.getByText(/95%/i)).toBeVisible();

    // And in the editor, Export latest draft (JSON) remains immediately available to rescue work
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Quota Recovery Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByLabel('Full name').fill('Kasun Silva');
    await page.getByRole('button', { name: 'Save contact' }).click();

    const autosaveBar = page.locator('[data-slot="editor-autosave-bar"]');
    const draftDownloadPromise = page.waitForEvent('download');
    await autosaveBar.getByRole('button', { name: 'Export', exact: true }).click();
    await autosaveBar.getByRole('button', { name: /Export latest draft \(JSON\)/i }).click();
    const draftDownload = await draftDownloadPromise;
    expect(draftDownload.suggestedFilename()).toMatch(/\.json$/i);
  });

  test('supports a keyboard-only create, edit, save, and navigate flow with heading focus transfer', async ({
    page,
  }) => {
    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Navigate to Create via keyboard activation on primary nav link
    const createLink = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', {
      name: 'Create',
    });
    await createLink.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/create$/);
    await expect(page.locator('#main-content h1')).toBeFocused();

    // Fill title and submit with keyboard
    const titleInput = page.getByLabel('Resume title');
    await titleInput.focus();
    await page.keyboard.type('Keyboard Only Resume');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await expect(page.locator('#main-content h1')).toBeFocused();

    // Fill contact full name and save via keyboard
    const nameInput = page.getByLabel('Full name');
    await nameInput.focus();
    await page.keyboard.type('Nadeesha Perera');
    const saveContactBtn = page.getByRole('button', { name: 'Save contact' });
    await saveContactBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-slot="autosave-live-announcer"]')).toContainText(
      /Changes saved locally/i,
    );

    // Navigate to Settings via keyboard and confirm focus moves to Settings h1
    const settingsLink = page
      .getByRole('navigation', { name: 'Primary' })
      .getByRole('link', { name: 'Settings' });
    await settingsLink.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/settings$/);
    await expect(page.locator('#main-content h1')).toBeFocused();
  });

  test('handles wrong file upload, Word bullet paste, review commit, and odd-title safe .tex download in one journey', async ({
    page,
  }) => {
    await page.goto('/#/import');

    // 1. Reject .docx upload with plain-language guidance
    await page.locator('#txt-resume-upload').setInputFiles({
      name: 'old-cv.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('PK\x03\x04fake-docx'),
    });
    await expect(page.getByRole('alert')).toContainText(/Word|copy and paste/i);

    // 2. Paste Word-style text with bullet glyphs and en-dashes
    const wordText = [
      'Name: José Müller',
      'Email: jose@example.com',
      'Phone: +94 77 555 0101',
      '',
      'SUMMARY',
      'Lead engineer building offline-first web applications.',
      '',
      'EXPERIENCE',
      'Lead Engineer – Acme Labs (2022 – Present)',
      '• Built offline-first web tools',
      '▪ Reduced build time by 40%',
    ].join('\n');

    await page.getByLabel(/Raw resume text/i).fill(wordText);
    await page.getByRole('button', { name: 'Parse and review text' }).click();

    // 3. Set an odd title with accents, quotes, slashes, and emoji, then commit
    await page.getByLabel('Resume title').fill('José / "Lead" CV 🚀');
    await page.getByRole('button', { name: 'Accept unambiguous' }).click();
    await page.getByRole('button', { name: /Commit|Open in editor|Create resume/i }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 4. Export .tex and verify ASCII-safe dated filename
    const texDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    const texDownload = await texDownloadPromise;
    expect(texDownload.suggestedFilename()).toMatch(/^Jose-Lead-CV-\d{4}-\d{2}-\d{2}\.tex$/);
  });
});
