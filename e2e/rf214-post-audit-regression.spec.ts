import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  buildProductionBundle,
  removeProductionBundle,
  serveProductionBundle,
} from './helpers/productionServer';

const PREFIX = '/ResumeForge/';
const INDICATOR = '[data-slot="offline-readiness-indicator"]';

const IMPORT_TEXT = [
  'Grace Hopper',
  'grace.hopper@example.invalid | +1 202 555 0143',
  '',
  'Summary',
  'Compiler pioneer who makes machines easier for people to use.',
  '',
  'Experience',
  'Rear Admiral - United States Navy (1943 - 1986)',
  '- Led development of the first compiler for a programming language.',
  '',
  'Education',
  'PhD Mathematics - Yale University (1930 - 1934)',
  '',
  'Skills',
  'COBOL, Compilers, Teaching',
].join('\n');

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize('NFKC')
      .split(/[^\p{L}\p{N}@.]+/u)
      .map((word) => word.replace(/^\.+|\.+$/g, ''))
      .filter((word) => word.length > 1),
  );
}

test.describe('RF-214: post-audit regression journeys', () => {
  test('type, navigate away, come back: what was typed and saved is still there', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF214 Navigate');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    await page.getByLabel('Full name', { exact: true }).fill('Katherine Johnson');
    await page.getByLabel('Email', { exact: true }).fill('katherine@example.invalid');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    // Away to Settings and the Dashboard, then back through the Dashboard list.
    await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
    await expect(page.getByText('RF214 Navigate').first()).toBeVisible();
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await page.waitForURL(/#\/editor\//);

    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Katherine Johnson');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(
      'katherine@example.invalid',
    );

    // Browser back/forward keeps the editor on the same resume.
    await page.goBack();
    await page.goForward();
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Katherine Johnson');

    // A reload restores it from IndexedDB.
    await page.reload();
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Katherine Johnson');
  });

  test('import, inspect the review, open in the editor, compile, and the exported PDF text matches what the ATS panel reads', async ({
    page,
  }) => {
    test.setTimeout(180_000);

    await page.goto('/#/import');
    await page.locator('#raw-resume-text').fill(IMPORT_TEXT);
    await page.getByRole('button', { name: /Parse/i }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Review parsed candidates' }),
    ).toBeVisible();
    // Inspect: the original text is shown untouched next to the candidates.
    await expect(page.getByLabel('Original source lines')).toContainText('Grace Hopper');
    await expect(page.getByLabel('Original source lines')).toContainText(
      'COBOL, Compilers, Teaching',
    );

    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
    await page.getByRole('button', { name: 'Accept Full name' }).click();
    await page.getByRole('button', { name: 'Accept Email' }).click();
    // Accept every remaining candidate (work history, education, skills) one by one.
    const pending = page.locator('button[aria-label^="Accept "]').filter({ hasText: /^Accept$/ });
    while ((await pending.count()) > 0) await pending.first().click();
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Grace Hopper');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(
      'grace.hopper@example.invalid',
    );

    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const exportPdf = page.getByRole('button', { name: 'Export PDF' });
    await expect(exportPdf).toBeEnabled({ timeout: 90_000 });

    const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
    await atsPanel.getByRole('button', { name: 'Inspect extracted text' }).click();
    const inspector = atsPanel.locator('[data-slot="ats-extracted-text-inspector"]');
    await expect(inspector).toContainText('Grace Hopper');
    const panelText = (await inspector.innerText()) ?? '';

    const downloadPromise = page.waitForEvent('download');
    await exportPdf.click();
    const download = await downloadPromise;
    const bytes = readFileSync((await download.path())!);
    expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // The app-side anchors must be in the ATS panel regardless of the host tools.
    for (const anchor of ['Grace Hopper', 'grace.hopper@example.invalid', 'COBOL']) {
      expect(panelText).toContain(anchor);
    }

    // Compare with an independent reader (poppler) when it is installed, as the interop test does.
    let pdfText: string | null = null;
    try {
      const dir = mkdtempSync(join(tmpdir(), 'rf214-'));
      const pdfPath = join(dir, 'resume.pdf');
      writeFileSync(pdfPath, bytes);
      pdfText = execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      test.info().annotations.push({
        type: 'skipped-check',
        description: 'pdftotext (poppler-utils) is not installed; PDF text equality not compared.',
      });
    }
    if (pdfText !== null) {
      for (const anchor of ['Grace Hopper', 'grace.hopper@example.invalid', 'COBOL']) {
        expect(pdfText).toContain(anchor);
      }
      // Every word poppler reads from the downloaded file is also read by the ATS panel.
      const inPanel = words(panelText);
      const missing = [...words(pdfText)].filter((word) => !inPanel.has(word));
      expect(missing, `words in the PDF the ATS panel did not read: ${missing.join(', ')}`).toEqual(
        [],
      );
    }
  });

  test.describe('offline reload', () => {
    test.describe.configure({ mode: 'serial' });
    let distDir = '';

    test.beforeAll(() => {
      test.setTimeout(180_000);
      distDir = buildProductionBundle();
    });
    test.afterAll(() => {
      removeProductionBundle(distDir);
    });

    test('a saved resume reopens after reloading with no network', async ({ page, context }) => {
      test.setTimeout(300_000);
      const { server, origin } = await serveProductionBundle(distDir, PREFIX);
      try {
        await page.goto(`${origin}${PREFIX}#/create`);
        await page.locator('#create-resume-title').fill('RF214 Offline');
        await page.getByRole('button', { name: 'Create blank resume' }).click();
        await page.waitForURL(/#\/editor\//);
        await page.getByLabel('Full name', { exact: true }).fill('Offline Ada');
        await page.getByRole('button', { name: 'Save contact' }).click();
        await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();
        const editorUrl = page.url();
        await page.goto(`${origin}${PREFIX}#/settings`);
        await page.getByRole('button', { name: /^Download compiler/ }).click();
        await expect(page.locator(INDICATOR)).toHaveAttribute('data-offline-ready', 'true', {
          timeout: 180_000,
        });

        await context.setOffline(true);
        await page.goto(editorUrl);
        await page.reload();
        await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Offline Ada');
        await expect(page.locator('.cm-editor').first()).toBeVisible();
      } finally {
        server.close();
      }
    });
  });
});
