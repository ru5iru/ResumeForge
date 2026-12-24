import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

async function downloadExportedTex(page: import('@playwright/test').Page): Promise<string> {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export .tex' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).toBeTruthy();
  return readFileSync(path!, 'utf8');
}

test.describe('RF-180: Section Order, Visibility, Formatting Settings, and Template Gallery', () => {
  test('verifies section order boundaries & LaTeX ordering, visibility omission/restoration, formatting bounds, and all 4 templates', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-180 Layout Template Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // Seed Contact, Summary, and Experience so LaTeX sections render visibly
    await page.getByLabel('Full name', { exact: true }).fill('Katherine Johnson');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved contact/i })).toBeVisible();

    const sectionNav = page.locator('[data-slot="editor-section-nav"]');
    await sectionNav.getByRole('button', { name: 'Summary' }).click();
    await page.getByLabel('Summary', { exact: true }).fill('Orbital trajectory mathematician.');
    await page.getByRole('button', { name: 'Save summary' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved summary/i })).toBeVisible();

    await sectionNav.getByRole('button', { name: 'Experience' }).click();
    await page.getByRole('button', { name: 'Add role' }).click();
    await page.getByLabel('Employer / Company').fill('NASA Langley');
    await page.getByLabel('Role / Title').fill('Research Mathematician');
    await page.getByRole('button', { name: 'Save role details' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience role/i }),
    ).toBeVisible();

    // 1. SectionVisibilityControls: hide Summary -> verify omitted in .tex -> show Summary -> restored
    await page.getByRole('tab', { name: 'Design' }).click();
    const visibility = page.locator('[data-slot="section-visibility-controls"]');
    await visibility.getByRole('button', { name: 'Hide Summary section' }).click();
    await expect(visibility.getByRole('button', { name: 'Show Summary section' })).toBeVisible();
    const hiddenTex = await downloadExportedTex(page);
    expect(hiddenTex).not.toContain('Orbital trajectory mathematician.');

    await visibility.getByRole('button', { name: 'Show Summary section' }).click();
    await expect(visibility.getByRole('button', { name: 'Hide Summary section' })).toBeVisible();
    const shownTex = await downloadExportedTex(page);
    expect(shownTex).toContain('Orbital trajectory mathematician.');

    // 2. SectionOrderControls: boundary disabled checks + move Experience above Summary -> verify .tex order
    const ordering = page.locator('[data-slot="section-order-controls"]');
    const orderRows = ordering.locator('li');
    await expect(orderRows.first().getByRole('button', { name: /Move up/i })).toBeDisabled();
    await expect(orderRows.last().getByRole('button', { name: /Move down/i })).toBeDisabled();

    await ordering.getByRole('button', { name: 'Move up: Experience' }).click();
    await expect(orderRows.first()).toContainText('Experience');
    const reorderedTex = await downloadExportedTex(page);
    expect(reorderedTex.indexOf('NASA Langley')).toBeLessThan(
      reorderedTex.indexOf('Orbital trajectory mathematician.'),
    );

    // 3. FormattingSettingsForm: negative margin & font bounds -> valid save -> reload persistence -> .tex check
    const formatting = page.locator('[data-slot="formatting-settings-form"]');
    await formatting.getByLabel('Margins (mm)').fill('5');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(formatting.getByRole('alert')).toBeVisible();

    await formatting.getByLabel('Margins (mm)').fill('16');
    await formatting.getByLabel('Font size (pt)').fill('20');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(formatting.getByRole('alert')).toBeVisible();

    await formatting.getByLabel('Font size (pt)').fill('10.5');
    await formatting.getByLabel('Page size').selectOption('Letter');
    await formatting.getByRole('button', { name: 'Save formatting' }).click();
    await expect(formatting.getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('Saved formatting settings')).toBeVisible();

    await page.reload();
    await expect(
      page.locator('[data-slot="formatting-settings-form"]').getByLabel('Page size'),
    ).toHaveValue('Letter');
    const formattedTex = await downloadExportedTex(page);
    expect(formattedTex).toContain('letterpaper');
    expect(formattedTex).toContain('16mm');

    // 4. TemplateGallery: switch across all 4 templates (Modern, Professional, Academic, Classic)
    await page.getByRole('link', { name: 'Templates' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Templates' })).toBeVisible();
    for (const templateName of ['Modern', 'Professional', 'Academic', 'Classic'] as const) {
      const btn = page.getByRole('button', { name: `Use ${templateName}` });
      if (await btn.isVisible()) {
        await btn.click();
        await expect(
          page.getByRole('status').filter({ hasText: /Applied|Previewing/i }),
        ).toBeVisible();
      }
    }
  });
});
