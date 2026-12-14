import { expect, test } from '@playwright/test';

const WORD_PASTE_RESUME = [
  'MAYA\u00A0PATEL',
  'maya.patel@example.invalid\t+1 (555) 234-5678',
  '',
  'EXPERIENCE',
  'Senior Engineer | Northwind Systems | 2021 - Present',
  '● Led “zero-downtime” billing migration',
  '○ Reduced p95 latency by 35%',
  '▪ Mentored 4 engineers',
].join('\n');

test.describe('RF-216: Pasted Word and PDF text parsing', () => {
  test('extracts name, email, phone, and Word bullets while keeping original text in review', async ({
    page,
  }) => {
    await page.goto('/#/import');

    await page.locator('#raw-resume-text').fill(WORD_PASTE_RESUME);
    await page.getByRole('button', { name: 'Parse and review text' }).click();

    await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toBeVisible();

    // Original text with smart quotes and Word bullets stays verbatim in the source pane
    const sourcePane = page.getByLabel('Original source lines');
    await expect(sourcePane).toContainText('● Led “zero-downtime” billing migration');

    // All-caps name is suggested as Full name (not a custom section)
    await expect(page.getByLabel('Edit Full name')).toHaveValue('MAYA PATEL');
    await expect(page.getByText('Custom sections')).toHaveCount(0);

    // Email and phone extracted from tab-separated header line
    await expect(page.getByLabel('Edit Email')).toHaveValue('maya.patel@example.invalid');
    await expect(page.getByLabel('Edit Phone')).toHaveValue('+1 (555) 234-5678');

    // Accept candidates and commit into the editor to verify bullets persist
    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
    await page.getByRole('button', { name: 'Accept Full name' }).click();
    await page.getByRole('button', { name: /Accept Northwind Systems/ }).click();
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();

    await expect(page).toHaveURL(/#\/editor\//);
    await page.getByRole('button', { name: 'Experience', exact: true }).click();
    await expect(page.locator('input[value*="zero-downtime"], textarea').first()).toBeVisible();
    await expect(
      page.locator('input[value=\'Led "zero-downtime" billing migration\']'),
    ).toHaveCount(1);
    await expect(page.locator('input[value="Reduced p95 latency by 35%"]')).toHaveCount(1);
    await expect(page.locator('input[value="Mentored 4 engineers"]')).toHaveCount(1);
  });
});
