import { expect, test } from '@playwright/test';

test.describe('RF-183: ATS Technical Readability Panel and Deterministic Suggestions', () => {
  test('verifies ATS checks, non-guarantee disclaimer, extracted text inspector, rule pass updates, and custom-source caveat', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-183 ATS Validation Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // 1. Compile sparse resume -> ATS panel shows honest non-guarantee disclaimer
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Compile anyway' }).click();
    const atsPanel = page.locator('[data-slot="ats-validation-panel"]');
    await expect(atsPanel).toBeVisible();
    await expect(atsPanel).toContainText(/technical readability|not guarantee|does not/i);

    // 2. Populate Contact, Experience, and Education, then recompile
    await page.getByLabel('Full name', { exact: true }).fill('Margaret Hamilton');
    await page.getByLabel('Email', { exact: true }).fill('margaret@example.com');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    const sectionNav = page.locator('[data-slot="editor-section-nav"]');
    await sectionNav.getByRole('button', { name: 'Experience' }).click();
    await page.getByRole('button', { name: 'Add role' }).click();
    await page.getByLabel('Employer / Company').fill('MIT Instrumentation Lab');
    await page.getByLabel('Role / Title').fill('Director of Software Engineering');
    await page.getByLabel('Start year').fill('1965');
    await page.getByLabel('End year').fill('1972');
    await page.getByRole('button', { name: 'Save role details' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience role/i }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Add bullet' }).click();
    await page
      .getByLabel('Bullet 1', { exact: true })
      .fill('Led priority-display flight software for Apollo guidance computer.');
    await page.getByRole('button', { name: 'Save bullets' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience bullets/i }),
    ).toBeVisible();

    await sectionNav.getByRole('button', { name: 'Education' }).click();
    await page.getByRole('button', { name: 'Add education' }).click();
    await page.getByLabel('Institution').fill('Earlham College');
    await page.getByLabel('Qualification / Degree').fill('B.A. Mathematics');
    await page.getByRole('button', { name: 'Save education' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved education/i })).toBeVisible();

    // Recompile and verify ATS checks & extracted text inspector
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(atsPanel).toContainText(/Margaret Hamilton|Pass/i);

    const extractedToggle = atsPanel.getByText(/Inspect extracted text|Extracted text/i).first();
    if (await extractedToggle.isVisible()) {
      await extractedToggle.click();
    }
    await expect(atsPanel).toContainText('Margaret Hamilton');
    await expect(atsPanel).toContainText('MIT Instrumentation Lab');

    // 3. Custom-source mode surfaces explicit custom-source caveat on compile
    await page.getByRole('button', { name: 'Edit custom LaTeX' }).click();
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    await expect(atsPanel).toContainText(/custom/i);
  });
});
