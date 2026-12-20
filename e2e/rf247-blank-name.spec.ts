import { expect, test } from '@playwright/test';
import { BUILTIN_TEMPLATES } from '../src/modules/templates/defaultRegistry';

test.describe('RF-247: a blank name never prints the resume title', () => {
  for (const registered of BUILTIN_TEMPLATES) {
    const template = registered.metadata.name;
    test(`${template}: an otherwise empty resume still compiles without the title`, async ({
      page,
    }) => {
      await page.goto('/#/create');
      await page.getByLabel('Resume title').fill('PRIVATE-DRAFT-TITLE');
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await expect(page).toHaveURL(/#\/editor\/.+$/);
      await page.getByRole('tab', { name: 'Design' }).click();
      const templateButton = page
        .getByRole('group', { name: 'Select resume template' })
        .getByRole('button', { name: template });
      await templateButton.click();
      await expect(templateButton).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'Compile PDF' }).click();
      await page.getByRole('button', { name: /anyway/i }).click();
      await expect(page.locator('[data-slot="pdf-preview-canvas"], canvas').first()).toBeVisible({
        timeout: 45_000,
      });
      const source = page.locator('[data-slot="editor-source-workspace"] .cm-content');
      await expect(source).toContainText('\\begin{document}');
      await expect(source).not.toContainText('PRIVATE-DRAFT-TITLE');
    });
  }
});
