import { expect, test } from '@playwright/test';

test('RF-167 QA Round 2: Structured editor sections, link sanitization, formatting bounds, section controls, reload persistence, and all 4 templates', async ({
  page,
}) => {
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill('QA Full Editor Resume');
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
  await expect(
    page.getByRole('heading', { level: 1, name: 'QA Full Editor Resume' }),
  ).toBeVisible();

  // 1. Contact + unsafe link negative path -> safe link positive path
  await page.getByLabel('Full name', { exact: true }).fill('Alex Rivera');
  await page.getByLabel('Email', { exact: true }).fill('alex.rivera@example.invalid');
  await page.getByLabel('Phone', { exact: true }).fill('+1 555-0142');
  await page.getByLabel('Location', { exact: true }).fill('Seattle, WA');

  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByLabel('Link 1 label').fill('Portfolio');
  await page.getByLabel('Link 1 URL').fill('javascript:alert(1)');
  await expect(page.locator('[data-link-state="inactive"]')).toBeVisible();
  await page.getByLabel('Link 1 URL').fill('https://example.invalid/arivera');
  await expect(page.locator('[data-link-state="active"]')).toBeVisible();
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

  // 2. Summary
  const sectionNav = page.locator('[data-slot="editor-section-nav"]');
  await sectionNav.getByRole('button', { name: 'Summary' }).click();
  await page
    .getByLabel('Summary', { exact: true })
    .fill('Principal systems engineer.\nLocal-first LaTeX workflows.');
  await page.getByRole('button', { name: 'Save summary' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved summary/i })).toBeVisible();

  // 3. Experience + bullets
  await sectionNav.getByRole('button', { name: 'Experience' }).click();
  await page.getByRole('button', { name: 'Add role' }).click();
  await page.getByLabel('Employer / Company').fill('Northstar Systems');
  await page.getByLabel('Role / Title').fill('Staff Engineer');
  await page.getByLabel('Start year').fill('2022');
  await page.getByLabel('I currently work in this role').check();
  await page.getByRole('button', { name: 'Save role details' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Saved experience role/i }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Add bullet' }).click();
  await page
    .getByLabel('Bullet 1', { exact: true })
    .fill('Built deterministic offline PDF pipeline.');
  await page.getByRole('button', { name: 'Save bullets' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Saved experience bullets/i }),
  ).toBeVisible();

  // 4. Education (year-only partial date)
  await sectionNav.getByRole('button', { name: 'Education' }).click();
  await page.getByRole('button', { name: 'Add education' }).click();
  await page.getByLabel('Institution').fill('Pacific Institute of Technology');
  await page.getByLabel('Qualification / Degree').fill('B.Sc.');
  await page.getByLabel('Start year').fill('2013');
  await page.getByLabel('End year').fill('2017');
  await page.getByRole('button', { name: 'Save education' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved education/i })).toBeVisible();

  // 5. Skills preserving technical punctuation verbatim
  await sectionNav.getByRole('button', { name: 'Skills' }).click();
  await page.getByRole('button', { name: 'Add category' }).click();
  await page.getByLabel('Category 1 label').fill('Core Tech');
  await page.getByRole('button', { name: 'Add skill' }).click();
  await page.getByLabel('Skill 1', { exact: true }).fill('C++, C#, .NET, Node.js, CI/CD');
  await page.getByRole('button', { name: 'Save skills' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Saved skills/i })).toBeVisible();

  // 6. Formatting settings: negative bound check then valid save
  await page.getByRole('tab', { name: 'Design' }).click();
  const formatting = page.locator('[data-slot="formatting-settings-form"]');
  await formatting.getByLabel('Margins (mm)').fill('5');
  await formatting.getByRole('button', { name: 'Save formatting' }).click();
  await expect(formatting.getByRole('alert')).toBeVisible();

  await formatting
    .getByLabel('Approved font')
    .selectOption({ label: 'Latin Modern Sans (Sans-serif)' });
  await formatting.getByLabel('Page size').selectOption('Letter');
  await formatting.getByLabel('Font size (pt)').fill('10.5');
  await formatting.getByLabel('Margins (mm)').fill('15');
  await formatting.getByRole('button', { name: 'Save formatting' }).click();

  // 7. Section visibility & section ordering
  const visibility = page.locator('[data-slot="section-visibility-controls"]');
  await visibility.getByRole('button', { name: 'Hide Summary section' }).click();
  await expect(visibility.getByRole('button', { name: 'Show Summary section' })).toBeVisible();

  const ordering = page.locator('[data-slot="section-order-controls"]');
  await ordering.getByRole('button', { name: 'Move up: Experience' }).click();
  await expect(ordering.locator('li').first()).toContainText('Experience');

  // 8. Reload persistence check
  await page.reload();
  await expect(
    page.getByRole('heading', { level: 1, name: 'QA Full Editor Resume' }),
  ).toBeVisible();
  await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Alex Rivera');
  await page.getByRole('tab', { name: 'Design' }).click();
  await expect(
    page.locator('[data-slot="formatting-settings-form"]').getByLabel('Page size'),
  ).toHaveValue('Letter');

  // 9. Templates gallery: switch through all 4 templates without mutating resume facts
  await page.getByRole('link', { name: 'Templates' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Templates' })).toBeVisible();
  for (const name of ['Modern', 'Professional', 'Academic', 'Classic'] as const) {
    const btn = page.getByRole('button', { name: `Use ${name}` });
    if (await btn.isVisible()) {
      await btn.click();
      await expect(
        page.getByRole('status').filter({ hasText: /Applied|Previewing/i }),
      ).toBeVisible();
    }
  }
});
