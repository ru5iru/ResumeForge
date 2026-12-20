import { expect, test } from '@playwright/test';

test.describe('RF-282: Lazy-loaded JSON Resume (schema 1.0.0) import', () => {
  test('rejects malformed JSON with a clear error, imports valid JSON Resume with unknown-field listing, and commits volunteer/work into Editor', async ({
    page,
  }) => {
    await page.goto('/#/import');
    const jsonInput = page.getByLabel('Import JSON Resume (.json)');
    await expect(jsonInput).toBeVisible();

    // 1. Negative path: malformed JSON shows a clear alert
    await jsonInput.setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{ malformed json !!!', 'utf8'),
    });
    await expect(page.getByRole('alert').filter({ hasText: /malformed JSON/i })).toBeVisible();

    // 2. Positive path: valid JSON Resume with all sections + unknown field
    const validPayload = JSON.stringify({
      $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
      basics: {
        name: 'Taylor Schema',
        email: 'taylor.schema@example.invalid',
        summary: 'Systems engineer.',
      },
      work: [
        {
          name: 'Northstar Systems',
          position: 'Staff Engineer',
          startDate: '2021-01',
          highlights: ['Delivered local-first compilation.'],
        },
      ],
      volunteer: [
        {
          organization: 'Open Source Guild',
          position: 'Mentor',
          startDate: '2022-05',
          highlights: ['Mentored contributors.'],
        },
      ],
      education: [{ institution: 'State Tech', studyType: 'B.Sc.', area: 'CS', startDate: '2016' }],
      skills: [{ name: 'Core', keywords: ['TypeScript', 'LaTeX'] }],
      projects: [{ name: 'ForgeTool', description: 'Local PDF tool.', keywords: ['WASM'] }],
      certificates: [{ name: 'Cloud Security', issuer: 'SecOrg', date: '2023-02' }],
      languages: [{ language: 'English', fluency: 'Native' }],
      publications: [{ name: 'Local PDFs', publisher: 'WebConf', releaseDate: '2024' }],
      customUnmappedKey: 'should-be-listed',
    });

    await jsonInput.setInputFiles({
      name: 'resume.json',
      mimeType: 'application/json',
      buffer: Buffer.from(validPayload, 'utf8'),
    });

    await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toBeVisible();
    await expect(page.locator('main')).toContainText('customUnmappedKey');
    await expect(page.getByLabel('Edit Full name')).toHaveValue('Taylor Schema');

    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Volunteering' })
      .click();
    await expect(
      page.locator('[data-slot="volunteer-editor"]').getByLabel('Organization'),
    ).toHaveValue('Open Source Guild');
  });
});
