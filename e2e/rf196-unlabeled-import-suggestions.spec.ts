import { expect, test } from '@playwright/test';

test.describe('RF-196: Suggest unlabeled import fields for confirmation', () => {
  test('pre-fills deterministic suggestions marked ambiguous, never auto-accepts them, and commits confirmed fields', async ({
    page,
  }) => {
    const rawText = [
      'Jordan Taylor',
      'jordan.taylor@example.invalid',
      '',
      'EXPERIENCE',
      'Senior Engineer | Acme Ltd | 2021 - Present',
      '- Built deterministic PDF tools',
      '',
      'EDUCATION',
      'B.Sc. Computer Science, State University, 2016 - 2020',
    ].join('\n');

    await page.goto('/#/create');
    await page.getByLabel('Raw resume text').fill(rawText);
    await page.getByRole('button', { name: 'Parse and review text' }).click();
    await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toBeVisible();

    // Suggestions are pre-filled
    await expect(page.getByLabel('Edit Full name')).toHaveValue('Jordan Taylor');
    const expSection = page.locator('[data-slot="review-experience-blocks"]');
    await expect(expSection.getByLabel('Experience 1 company')).toHaveValue('Acme Ltd');
    await expect(expSection.getByLabel('Experience 1 role')).toHaveValue('Senior Engineer');

    const eduSection = page.locator('[data-slot="review-education-blocks"]');
    await expect(eduSection.getByLabel('Education 1 institution')).toHaveValue('State University');
    await expect(eduSection.getByLabel('Education 1 qualification')).toHaveValue(
      'B.Sc. Computer Science',
    );

    // Clicking "Accept unambiguous fields" accepts Email, but NEVER auto-accepts the ambiguous suggestions
    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
    await expect(page.getByRole('button', { name: 'Accept Email' })).toHaveText('Accepted');
    await expect(page.getByRole('button', { name: 'Accept Full name' })).toHaveText('Accept');
    await expect(expSection.getByRole('button', { name: /^Accept / })).toHaveText('Accept');
    await expect(eduSection.getByRole('button', { name: /^Accept / })).toHaveText('Accept');

    // Explicitly confirm the suggestions and commit
    await page.getByRole('button', { name: 'Accept Full name' }).click();
    await expSection.getByRole('button', { name: /^Accept / }).click();
    await eduSection.getByRole('button', { name: /^Accept / }).click();
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    await page.waitForURL(/#\/editor\//);

    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Jordan Taylor');
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Experience' })
      .click();
    await expect(page.getByLabel('Employer / Company').first()).toHaveValue('Acme Ltd');
    await expect(page.getByLabel('Role / Title').first()).toHaveValue('Senior Engineer');
  });
});
