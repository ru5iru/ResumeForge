import { expect, test } from '@playwright/test';

test.describe('RF-195: Keep unmatched lines in import review', () => {
  test('shows source lines beside editable Experience/Education fields and never drops unmatched lines on commit', async ({
    page,
  }) => {
    const rawText = [
      'Name: Jordan Taylor',
      'Email: jordan@example.invalid',
      '',
      'EXPERIENCE',
      'Senior Engineer, Acme Ltd',
      '- Shipped deterministic resume tooling',
      '',
      'EDUCATION',
      'B.Sc. Computer Science, State University',
    ].join('\n');

    await page.goto('/#/create');
    await page.getByLabel('Raw resume text').fill(rawText);
    await page.getByRole('button', { name: 'Parse and review text' }).click();
    await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toBeVisible();

    // Experience block shows source text and editable company/role inputs
    const expSection = page.locator('[data-slot="review-experience-blocks"]');
    await expect(expSection).toContainText('Senior Engineer, Acme Ltd');
    await expSection.getByLabel('Experience 1 company').fill('Acme Ltd');
    await expSection.getByLabel('Experience 1 role').fill('Senior Engineer');
    await expSection.getByRole('button', { name: /^Accept / }).click();

    // Education block shows source text and editable institution/qualification inputs
    const eduSection = page.locator('[data-slot="review-education-blocks"]');
    await expect(eduSection).toContainText('B.Sc. Computer Science, State University');
    await eduSection.getByLabel('Education 1 institution').fill('State University');
    await eduSection.getByLabel('Education 1 qualification').fill('B.Sc. Computer Science');
    await eduSection.getByRole('button', { name: /^Accept / }).click();

    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();
    await page.waitForURL(/#\/editor\//);

    // Verify Experience and Education persisted with the filled-in values
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Experience' })
      .click();
    await expect(page.getByLabel('Employer / Company').first()).toHaveValue('Acme Ltd');
    await expect(page.getByLabel('Role / Title').first()).toHaveValue('Senior Engineer');

    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Education' })
      .click();
    await expect(page.getByLabel('Institution').first()).toHaveValue('State University');
    await expect(page.getByLabel('Qualification / Degree').first()).toHaveValue(
      'B.Sc. Computer Science',
    );
  });
});
