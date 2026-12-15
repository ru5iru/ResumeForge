import { expect, test } from '@playwright/test';

test.describe('RF-234: Stop ATS checks passing near-empty resumes', () => {
  test('reports Not enough content to assess for a name-and-email-only resume and switches to assessed checks once sections are added', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('Near Empty ATS Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 1. Add ONLY name and email, then compile
    await page.getByLabel('Full name', { exact: true }).fill('Ada Lovelace');
    await page.getByLabel('Email', { exact: true }).fill('ada@example.com');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
    await expect(atsPanel).toHaveAttribute('data-overall-status', 'not_assessed', {
      timeout: 55_000,
    });
    await expect(atsPanel).toContainText(/Not enough content to assess/i);
    await expect(atsPanel).toContainText(/Pass:\s*0/i);
    await expect(atsPanel.locator('[data-rule-id="ats.content-sufficiency"]')).toBeVisible();

    // 2. Add Experience content and recompile -> full ATS checks run with Pass > 0
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', { name: 'Experience' })
      .click();
    await page.getByRole('button', { name: 'Add role' }).click();
    await page.getByLabel('Employer / Company').fill('Analytical Engine Co');
    await page.getByLabel('Role / Title').fill('Principal Mathematician');
    await page.getByRole('button', { name: 'Save role' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience role/i }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Add bullet' }).click();
    await page
      .getByLabel('Bullet 1', { exact: true })
      .fill('Designed deterministic computational tables and verification workflows.');
    await page.getByRole('button', { name: 'Save bullets' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience bullets/i }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(atsPanel).not.toHaveAttribute('data-overall-status', 'not_assessed', {
      timeout: 55_000,
    });
    await expect(atsPanel).toContainText(/technical readability|do not guarantee/i);
  });
});
