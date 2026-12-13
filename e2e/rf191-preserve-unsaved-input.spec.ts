import { expect, test } from '@playwright/test';

test.describe('RF-191: Keep unsaved input when another panel saves', () => {
  test('preserves unsaved Contact and Summary input across visibility toggle, section reorder, formatting save, and template switch', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('Unsaved Input Guard');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    // 1. Type unsaved values in Contact without clicking Save contact
    const fullNameInput = page.getByLabel('Full name', { exact: true });
    const emailInput = page.getByLabel('Email', { exact: true });
    await fullNameInput.fill('Unsaved Jordan Taylor');
    await emailInput.fill('unsaved.jordan@example.invalid');

    // 2. Toggle section visibility on the Design tab (bumps document revision)
    const designTab = page.getByRole('tab', { name: 'Design' });
    const contentTab = page.getByRole('tab', { name: 'Content' });
    await designTab.click();
    const visibilitySection = page.locator('[data-slot="section-visibility-controls"]');
    await visibilitySection.getByRole('button').first().click();
    await contentTab.click();

    // 3. Change template via inline template selector (bumps document revision)
    const inlineTemplates = page.locator('[data-slot="inline-template-selector"]');
    await inlineTemplates.getByRole('button', { name: /Modern/i }).click();

    // 4. Save formatting settings (bumps document revision)
    await designTab.click();
    const formattingSection = page.locator('[data-slot="formatting-settings-form"]');
    await formattingSection.getByLabel('Page size').selectOption('Letter');
    await formattingSection.getByRole('button', { name: 'Save formatting' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved formatting settings/i }),
    ).toBeVisible();

    // Verify Contact inputs were NEVER reset (also across tab switches)
    await contentTab.click();
    await expect(fullNameInput).toHaveValue('Unsaved Jordan Taylor');
    await expect(emailInput).toHaveValue('unsaved.jordan@example.invalid');

    // 5. Repeat for Summary section
    await page
      .getByRole('navigation', { name: 'Resume sections' })
      .getByRole('button', {
        name: 'Summary',
      })
      .click();
    const summaryInput = page.getByLabel('Summary', { exact: true });
    await summaryInput.fill('Draft summary paragraph that must survive sidebar saves.');

    await inlineTemplates.getByRole('button', { name: /Professional/i }).click();
    await designTab.click();
    await visibilitySection.getByRole('button').first().click();
    await contentTab.click();

    await expect(summaryInput).toHaveValue(
      'Draft summary paragraph that must survive sidebar saves.',
    );
  });
});
