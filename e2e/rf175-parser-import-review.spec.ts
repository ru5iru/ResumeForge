import { expect, test } from '@playwright/test';

const SAMPLE_IMPORT_TEXT = [
  'Ada Lovelace',
  'ada@example.com | +44 20 7946 0958',
  '',
  'Summary',
  'Deterministic systems engineer specializing in offline tools.',
  '',
  'Experience',
  'Principal Engineer - Analytical Engine Labs (2021 - Present)',
  '- Built browser-local deterministic LaTeX pipeline.',
  '',
  'Education',
  'BSc Mathematics - University of London (2016 - 2020)',
  '',
  'Skills',
  'TypeScript, LaTeX, WebAssembly',
  '',
  'Unclassified footnote: ??? 42 mystery line',
].join('\n');

test.describe('RF-175: Deterministic Parser and Import Review Screen', () => {
  test('exercises Parse, Back without IndexedDB writes, Accept unambiguous, item Reject/Accept, title edit, and Commit to Editor', async ({
    page,
  }) => {
    await page.goto('/#/create');

    await page.locator('#raw-resume-text').fill(SAMPLE_IMPORT_TEXT);
    await page.getByRole('button', { name: /Parse/i }).click();

    await expect(
      page.getByRole('heading', { level: 2, name: 'Review parsed candidates' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 3, name: 'Original source text' }),
    ).toBeVisible();
    await expect(page.getByLabel('Original source lines')).toContainText(
      'Unclassified footnote: ??? 42 mystery line',
    );

    // Back to raw text writes zero records to IndexedDB
    await page.getByRole('button', { name: 'Back to raw text' }).click();
    await expect(page.locator('#raw-resume-text')).toBeVisible();
    await page.goto('/#/');
    await expect(page.getByText('No resumes yet')).toBeVisible();

    // Re-parse, edit title, accept unambiguous, reject phone, and commit
    await page.goto('/#/create');
    await page.locator('#raw-resume-text').fill(SAMPLE_IMPORT_TEXT);
    await page.getByRole('button', { name: /Parse/i }).click();

    await page.locator('#review-resume-title').fill('RF-175 Imported Engineer');
    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();

    // Edit Full name inline and explicitly accept Full name & Email while rejecting Phone
    await page.getByLabel('Edit Full name').fill('Ada Lovelace-Byron');
    await page.getByRole('button', { name: 'Accept Full name' }).click();
    await page.getByRole('button', { name: 'Accept Email' }).click();
    await page.getByRole('button', { name: 'Reject Phone' }).click();

    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.getByRole('heading', { level: 1, name: 'Resume editor' })).toBeVisible();

    // Verify approved & edited fields persisted in Editor & survive reload; rejected phone omitted
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Ada Lovelace-Byron');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('ada@example.com');
    await expect(page.getByLabel('Phone', { exact: true })).toHaveValue('');

    await page.reload();
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Ada Lovelace-Byron');
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('ada@example.com');
  });
});
