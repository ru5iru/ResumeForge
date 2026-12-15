import { expect, test } from '@playwright/test';

test.describe('RF-230: Validate empty and incomplete entries in every section', () => {
  test('refuses saving empty Education, Experience, Project, and Certification entries with inline messages and no false success status', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('RF-230 Validation Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    const sectionNav = page.getByRole('navigation', { name: 'Resume sections' });

    // 1. Experience: Add empty role -> Save role -> refused with employer/role error, never reports Saved
    await sectionNav.getByRole('button', { name: 'Experience' }).click();
    await page.getByRole('button', { name: 'Add role' }).click();
    await page.getByRole('button', { name: 'Save role' }).click();
    await expect(page.getByText(/Enter an employer or role title/i)).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience role/i }),
    ).toHaveCount(0);

    // Filling Role allows saving cleanly
    await page.getByLabel('Role / Title', { exact: true }).first().fill('Software Engineer');
    await page.getByRole('button', { name: 'Save role' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience role/i }),
    ).toBeVisible();

    // 2. Education: Add empty education -> Save education -> refused with institution error
    await sectionNav.getByRole('button', { name: 'Education' }).click();
    await page.getByRole('button', { name: 'Add education' }).click();
    await page.getByRole('button', { name: 'Save education' }).click();
    await expect(page.getByText(/Enter a school or institution name/i)).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /Saved education/i })).toHaveCount(0);

    await page.getByLabel('Institution', { exact: true }).first().fill('University of Moratuwa');
    await page.getByRole('button', { name: 'Save education' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved education/i })).toBeVisible();

    // 3. Projects: Add empty project -> Save projects -> refused with project name error
    await sectionNav.getByRole('button', { name: 'Projects' }).click();
    await page.getByRole('button', { name: 'Add project' }).click();
    await page.getByRole('button', { name: 'Save projects' }).click();
    await expect(
      page.getByRole('alert').filter({ hasText: /Enter a project name/i }),
    ).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /Saved projects/i })).toHaveCount(0);

    await page.getByLabel('Project title', { exact: true }).first().fill('ResumeForge');
    await page.getByRole('button', { name: 'Save projects' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved projects/i })).toBeVisible();

    // 4. Certifications: Add empty certification -> Save certifications -> refused with certification name error
    await sectionNav.getByRole('button', { name: 'Certifications' }).click();
    await page.getByRole('button', { name: 'Add certification' }).click();
    await page.getByRole('button', { name: 'Save certifications' }).click();
    await expect(page.getByText(/Enter a certification name/i)).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /Saved certifications/i })).toHaveCount(
      0,
    );

    await page.getByLabel('Credential name', { exact: true }).first().fill('CKAD');
    await page.getByRole('button', { name: 'Save certifications' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved certifications/i }),
    ).toBeVisible();
  });
});
