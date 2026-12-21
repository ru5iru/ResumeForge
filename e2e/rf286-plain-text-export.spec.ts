import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-286: Lazy plain-text export for application forms', () => {
  test('downloads UTF-8 .txt respecting sectionOrder and hiddenSections without compiling', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // 1. Download plain text directly (no PDF compile needed)
    const dl1Promise = page.waitForEvent('download');
    await page
      .locator('[data-slot="editor-export-menu"]')
      .getByRole('button', { name: 'Export', exact: true })
      .click();
    await page.getByRole('button', { name: 'Download plain text' }).click();
    const dl1 = await dl1Promise;
    expect(dl1.suggestedFilename()).toMatch(/\.txt$/);
    const path1 = await dl1.path();
    expect(path1).toBeTruthy();
    const txt1 = readFileSync(path1!, 'utf8');
    expect(txt1).toContain('Name: Jordan Taylor');
    expect(txt1).toContain('SUMMARY');
    expect(txt1).toContain('EXPERIENCE');
    expect(txt1).toContain('SKILLS');
    expect(txt1).toContain('- Designed local-first browser storage');

    // 2. Hide Skills in Design tab and download again -> SKILLS must be omitted
    await page.getByRole('tab', { name: 'Design' }).click();
    await page
      .locator('[data-slot="section-visibility-controls"]')
      .getByRole('button', { name: /Hide Skills/i })
      .click();
    await expect(
      page
        .locator('[data-slot="section-visibility-controls"]')
        .getByRole('button', { name: /Show Skills/i }),
    ).toBeVisible();

    const dl2Promise = page.waitForEvent('download');
    await page
      .locator('[data-slot="editor-export-menu"]')
      .getByRole('button', { name: 'Export', exact: true })
      .click();
    await page.getByRole('button', { name: 'Download plain text' }).click();
    const dl2 = await dl2Promise;
    const path2 = await dl2.path();
    const txt2 = readFileSync(path2!, 'utf8');
    expect(txt2).not.toContain('SKILLS');
    expect(txt2).toContain('EXPERIENCE');
  });
});
