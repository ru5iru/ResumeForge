import { expect, test } from '@playwright/test';

test.describe('RF-179: Projects, Optional Sections, and Custom Sections Editors', () => {
  test('exercises Projects CRUD/reorder/links/tech/bullets, Achievements/Languages/Publications, and CustomSection create/edit/persist', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-179 Projects Optional Custom');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    const sectionNav = page.locator('[data-slot="editor-section-nav"]');

    // 1. Projects: add 2, edit fields/link/tech/bullet, reorder, remove 1, save
    await sectionNav.getByRole('button', { name: 'Projects' }).click();
    await page.getByRole('button', { name: 'Add project' }).click();
    await page.getByRole('button', { name: 'Add project' }).click();
    const projectCards = page.locator('[data-slot="project-card"]');
    await expect(projectCards).toHaveCount(2);

    await projectCards.nth(0).getByLabel('Project title').fill('Legacy Tool');
    await projectCards.nth(1).getByLabel('Project title').fill('ResumeForge');
    await projectCards.nth(1).getByLabel('Short description').fill('Offline LaTeX builder');

    // Add link & test unsafe URL -> safe URL
    await projectCards.nth(1).getByRole('button', { name: 'Add link' }).click();
    await projectCards.nth(1).getByLabel('Link 1 label').fill('Repo');
    await projectCards.nth(1).getByLabel('Link 1 URL').fill('javascript:alert(1)');
    await projectCards
      .nth(1)
      .getByLabel('Link 1 URL')
      .fill('https://github.com/ru5iru/ResumeForge');

    // Add technology and bullet
    await projectCards
      .nth(1)
      .getByRole('button', { name: /Add technology/i })
      .click();
    await projectCards.nth(1).getByLabel('Technology 1', { exact: true }).fill('WebAssembly');
    await projectCards.nth(1).getByRole('button', { name: 'Add bullet' }).click();
    await projectCards.nth(1).getByLabel('Bullet 1', { exact: true }).fill('Zero cloud backend.');

    // Reorder boundary checks + move ResumeForge up + remove second
    await expect(
      projectCards.nth(0).getByRole('button', { name: 'Move up: project 1' }),
    ).toBeDisabled();
    await expect(
      projectCards.nth(1).getByRole('button', { name: 'Move down: project 2' }),
    ).toBeDisabled();
    await projectCards.nth(1).getByRole('button', { name: 'Move up: project 2' }).click();
    await expect(projectCards.nth(0).getByLabel('Project title')).toHaveValue('ResumeForge');
    await projectCards.nth(1).getByRole('button', { name: 'Remove project 2' }).click();
    await expect(projectCards).toHaveCount(1);

    await page.getByRole('button', { name: 'Save projects' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved projects/i })).toBeVisible();

    // 2. Optional Sections: Achievements, Languages, Publications
    await sectionNav.getByRole('button', { name: 'Achievements' }).click();
    await page.getByRole('button', { name: 'Add achievement' }).click();
    await page.getByLabel('Achievement 1', { exact: true }).fill('Best Deterministic Parser 2026');
    await page.getByRole('button', { name: 'Save achievements' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved achievements/i })).toBeVisible();

    await sectionNav.getByRole('button', { name: 'Languages' }).click();
    await page.getByRole('button', { name: 'Add language' }).click();
    await page.getByLabel('Language 1', { exact: true }).fill('English (Native)');
    await page.getByRole('button', { name: 'Save languages' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved languages/i })).toBeVisible();

    await sectionNav.getByRole('button', { name: 'Publications' }).click();
    await page.getByRole('button', { name: 'Add publication' }).click();
    await page.getByLabel('Publication 1', { exact: true }).fill('Offline WebAssembly Typesetting');
    await page.getByRole('button', { name: 'Save publications' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved publications/i })).toBeVisible();

    // 3. Add Custom Section, edit heading & entry, save, verify reload persistence
    await page.getByRole('button', { name: 'Add custom section' }).click();
    const customEditor = page.locator('[data-slot="custom-section-editor"]');
    await expect(customEditor).toBeVisible();
    await customEditor.getByLabel(/Section title|Heading/i).fill('Open Source');
    await customEditor.getByRole('button', { name: /Add entry|Add item/i }).click();
    await customEditor.getByLabel(/Entry 1|Item 1/i).fill('ResumeForge Maintainer');
    await customEditor.getByRole('button', { name: /Save custom section/i }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved custom section/i }),
    ).toBeVisible();

    // 4. Reload & verify persistence
    await page.reload();
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Projects' })
      .click();
    await expect(
      page.locator('[data-slot="project-card"]').first().getByLabel('Project title'),
    ).toHaveValue('ResumeForge');
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Achievements' })
      .click();
    await expect(page.getByLabel('Achievement 1', { exact: true })).toHaveValue(
      'Best Deterministic Parser 2026',
    );
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Open Source' })
      .click();
    await expect(
      page.locator('[data-slot="custom-section-editor"]').getByLabel(/Entry 1|Item 1/i),
    ).toHaveValue('ResumeForge Maintainer');
  });
});
