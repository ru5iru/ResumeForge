import { expect, test } from '@playwright/test';

test.describe('RF-189: Dashboard contains only user-facing content', () => {
  test('removes developer scaffolding and keeps Create, Templates, and Settings reachable from resume list header', async ({
    page,
  }) => {
    await page.goto('/#/');

    await expect(page.getByRole('heading', { level: 1, name: 'ResumeForge' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Your resumes' })).toBeVisible();

    // Developer scaffolding is completely gone
    await expect(page.getByText('LaTeX proof-of-concept fixture')).toHaveCount(0);
    await expect(page.getByText('sample-resume.tex')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'New resume dialog' })).toHaveCount(0);
    await expect(page.getByText('Local workspace capabilities')).toHaveCount(0);

    // Resume list header provides Create resume, while Templates and Settings live in primary navigation
    const resumesSection = page.locator('section[aria-labelledby="resumes-heading"]');
    await expect(resumesSection.getByRole('link', { name: 'Create resume' })).toHaveAttribute(
      'href',
      /#\/create$/,
    );
    const primaryNav = page.getByRole('navigation', { name: 'Primary' });
    await expect(primaryNav.getByRole('link', { name: 'Templates' })).toHaveAttribute(
      'href',
      /#\/templates$/,
    );
    await expect(primaryNav.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      /#\/settings$/,
    );
  });
});
