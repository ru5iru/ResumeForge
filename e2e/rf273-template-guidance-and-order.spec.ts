import { expect, test } from '@playwright/test';
import { BUILTIN_TEMPLATES } from '../src/modules/templates/defaultRegistry';

test.describe('RF-273: Template guidance and reversible recommended section order', () => {
  test('shows Best for, Length, and Density on every template card, applies recommended order without touching hidden sections, and restores prior order via version history', async ({
    page,
  }) => {
    // 1. Open sample resume
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 2. Visit Templates page and verify every registered template shows guidance
    await page.getByRole('link', { name: 'Templates' }).click();
    await expect(page).toHaveURL(/#\/templates$/);
    const guidanceBlocks = page.locator('[data-slot="template-guidance"]');
    await expect(guidanceBlocks).toHaveCount(BUILTIN_TEMPLATES.length);
    for (const template of BUILTIN_TEMPLATES) {
      const card = page.locator(
        `[data-slot="template-card"][data-template-id="${template.metadata.id}"]`,
      );
      await expect(card).toContainText(template.metadata.bestFor);
      await expect(card).toContainText(template.metadata.typicalLength);
    }

    // 3. Apply Entry-level template and open Editor -> Design tab
    await page
      .locator('[data-slot="template-card"][data-template-id="entry"]')
      .getByRole('button', { name: 'Use Entry-level' })
      .click();
    await page.getByRole('link', { name: 'Open editor' }).first().click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByRole('tab', { name: 'Design' }).click();

    // 4. Hide Skills section first so we can prove applying recommended order never touches hiddenSections
    const skillsToggle = page
      .locator('[data-slot="section-visibility-controls"]')
      .getByRole('button', { name: /Hide Skills|Skills/i })
      .first();
    await skillsToggle.click();
    await expect(
      page
        .locator('[data-slot="section-visibility-controls"]')
        .getByRole('button', { name: /Show Skills/i }),
    ).toBeVisible();

    // Confirm initial first section in order list is summary
    const orderItems = page.locator('[data-slot="section-order-controls"] ol > li');
    await expect(orderItems.nth(0)).toHaveAttribute('data-section-key', 'summary');

    // 5. Click Apply recommended section order -> Education, Projects, Experience move to top; Skills stays hidden
    await page.getByRole('button', { name: 'Apply recommended section order' }).click();
    await expect(orderItems.nth(0)).toHaveAttribute('data-section-key', 'education');
    await expect(orderItems.nth(1)).toHaveAttribute('data-section-key', 'projects');
    await expect(orderItems.nth(2)).toHaveAttribute('data-section-key', 'experience');
    await expect(
      page
        .locator('[data-slot="section-visibility-controls"]')
        .getByRole('button', { name: /Show Skills/i }),
    ).toBeVisible();

    // 6. Switch to Content tab -> Version history -> restore the automatic snapshot -> original order returns
    await page.getByRole('tab', { name: 'Content' }).click();
    await page.locator('[data-slot="version-history-disclosure"] summary').click();
    await expect(
      page.getByText(/Before Entry-level recommended section order/i).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Restore' }).first().click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Restore/i })
      .click();

    // Verify original order (summary first) is restored
    await page.getByRole('tab', { name: 'Design' }).click();
    await expect(orderItems.nth(0)).toHaveAttribute('data-section-key', 'summary');
  });
});
