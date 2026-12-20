import { expect, test } from '@playwright/test';

test.describe('RF-281: Unlabeled experience line suggestions keep ambiguity flags in review', () => {
  test('suggests em-dash and 3-part comma experience lines as ambiguous, never auto-accepts them, and commits when confirmed', async ({
    page,
  }) => {
    await page.goto('/#/import');
    await expect(page.getByRole('heading', { level: 1, name: 'Import a resume' })).toBeVisible();

    const sampleText = [
      'Quinn Morales',
      'quinn.morales@example.invalid',
      '',
      'Experience',
      'Principal Developer — Vertex Tooling (Feb 2021 - Present)',
      '- Shipped offline-capable PWA compiler.',
      '',
      'Staff Engineer, Lighthouse Robotics, Jan 2019 - Jan 2021',
      '- Architected deterministic telemetry pipelines.',
    ].join('\n');

    await page.getByLabel('Raw resume text').fill(sampleText);
    await page.getByRole('button', { name: 'Parse and review text' }).click();
    await expect(page.getByRole('heading', { name: 'Review parsed candidates' })).toBeVisible();

    const expSection = page.locator('[data-slot="review-experience-blocks"]');
    await expect(expSection.getByLabel('Experience 1 role')).toHaveValue('Principal Developer');
    await expect(expSection.getByLabel('Experience 1 company')).toHaveValue('Vertex Tooling');
    await expect(expSection.getByLabel('Experience 2 role')).toHaveValue('Staff Engineer');
    await expect(expSection.getByLabel('Experience 2 company')).toHaveValue('Lighthouse Robotics');

    // "Accept unambiguous fields" accepts Email, but NEVER auto-accepts ambiguous experience suggestions
    await page.getByRole('button', { name: 'Accept unambiguous fields' }).click();
    await expect(page.getByRole('button', { name: 'Accept Email' })).toHaveText('Accepted');
    const expAcceptButtons = expSection.getByRole('button', { name: /^Accept / });
    await expect(expAcceptButtons).toHaveCount(2);
    await expect(expAcceptButtons.nth(0)).toHaveText('Accept');
    await expect(expAcceptButtons.nth(1)).toHaveText('Accept');

    // Explicitly confirm and commit
    await page.getByRole('button', { name: 'Accept Full name' }).click();
    await expAcceptButtons.nth(0).click();
    await expAcceptButtons.nth(1).click();
    await page.getByRole('button', { name: 'Create resume from approved fields' }).click();

    await expect(page).toHaveURL(/#\/editor\/.+$/);
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Experience' })
      .click();
    await expect(page.getByLabel('Role / Title').first()).toHaveValue('Principal Developer');
    await expect(page.getByLabel('Employer / Company').first()).toHaveValue('Vertex Tooling');
  });
});
