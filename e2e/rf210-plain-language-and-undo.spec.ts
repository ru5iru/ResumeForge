import { expect, test, type Page } from '@playwright/test';

async function createResume(page: Page, title: string): Promise<string> {
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
  return page.url().split('/editor/')[1]!.split(/[?#]/)[0]!;
}

const INTERNAL =
  /revision|schema|canonical|\bUTC\b|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}/i;

test.describe('RF-210: plain language and recoverable destructive actions', () => {
  test('no internal identifiers appear on the Dashboard, editor or save messages', async ({
    page,
  }) => {
    const id = await createResume(page, 'RF210 Plain Language');
    expect(id.length).toBeGreaterThan(8);

    await expect(
      page.getByRole('heading', { level: 1, name: 'RF210 Plain Language' }),
    ).toBeVisible();
    await page.getByLabel('Full name', { exact: true }).fill('Plain Person');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^Saved contact$/ })).toBeVisible();

    const editorText = await page.locator('body').innerText();
    expect(editorText).not.toMatch(INTERNAL);

    await page.getByRole('tab', { name: 'Design' }).click();
    const designText = await page.locator('body').innerText();
    expect(designText).not.toMatch(INTERNAL);
    expect(designText).not.toContain('Canonical revision');

    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: 'RF210 Plain Language' })).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(INTERNAL);

    // A missing resume gives a plain message, not an ID
    await page.goto('/#/editor/00000000-0000-4000-8000-000000000000');
    await expect(page.getByText(/doesn't exist or was deleted/)).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(INTERNAL);
  });

  test('removing an education entry can be undone, dismissed, and the restore keeps order and values', async ({
    page,
  }) => {
    await createResume(page, 'RF210 Education Undo');
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Education' })
      .click();
    await page.getByRole('button', { name: 'Add education' }).click();
    await page.getByRole('button', { name: 'Add education' }).click();
    const cards = page.locator('[data-slot="education-card"]');
    await cards.nth(0).getByLabel('Institution').fill('First University');
    await cards.nth(1).getByLabel('Institution').fill('Second Institute');

    // Nothing to undo yet
    await expect(page.locator('[data-slot="undo-removal"]')).toHaveCount(0);

    await cards.nth(0).getByRole('button', { name: 'Remove education 1' }).click();
    await expect(cards).toHaveCount(1);
    const notice = page.locator('[data-slot="undo-removal"]');
    await expect(notice).toContainText('Removed education 1.');
    await notice.getByRole('button', { name: 'Undo' }).click();
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0).getByLabel('Institution')).toHaveValue('First University');
    await expect(cards.nth(1).getByLabel('Institution')).toHaveValue('Second Institute');
    await expect(notice).toHaveCount(0);

    // Dismiss keeps it removed
    await cards.nth(1).getByRole('button', { name: 'Remove education 2' }).click();
    await expect(cards).toHaveCount(1);
    await notice.getByRole('button', { name: 'Dismiss' }).click();
    await expect(notice).toHaveCount(0);
    await expect(cards).toHaveCount(1);
  });

  test('removed contact link, skill and bullet can be undone', async ({ page }) => {
    await createResume(page, 'RF210 Misc Undo');
    // Contact link
    await page.getByRole('button', { name: 'Add link' }).click();
    await page.getByRole('button', { name: 'Add link' }).click();
    const removeLinks = page.getByRole('button', { name: 'Remove link' });
    await expect(removeLinks).toHaveCount(2);
    await removeLinks.first().click();
    await expect(removeLinks).toHaveCount(1);
    await page.locator('[data-slot="undo-removal"]').getByRole('button', { name: 'Undo' }).click();
    await expect(removeLinks).toHaveCount(2);

    // Skills
    const nav = page.locator('[data-slot="editor-section-nav"]');
    await nav.getByRole('button', { name: 'Skills' }).click();
    await page.getByRole('button', { name: 'Add category' }).click();
    await page.getByLabel('Category 1 label').fill('Languages');
    await page.getByRole('button', { name: 'Add skill' }).click();
    await page.getByLabel('Skill 1', { exact: true }).fill('TypeScript');
    await page.getByRole('button', { name: 'Remove skill 1' }).click();
    await expect(page.getByLabel('Skill 1', { exact: true })).toHaveCount(0);
    await page.locator('[data-slot="undo-removal"]').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByLabel('Skill 1', { exact: true })).toHaveValue('TypeScript');

    await page.getByRole('button', { name: 'Remove category 1' }).click();
    await expect(page.getByLabel('Category 1 label')).toHaveCount(0);
    await page.locator('[data-slot="undo-removal"]').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByLabel('Category 1 label')).toHaveValue('Languages');
  });

  test('a removed role and a removed custom section can be restored and stay restored after reload', async ({
    page,
  }) => {
    await createResume(page, 'RF210 Saved Removal');
    const nav = page.locator('[data-slot="editor-section-nav"]');

    // Role
    await nav.getByRole('button', { name: 'Experience' }).click();
    await page.getByRole('button', { name: 'Add role' }).click();
    const card = page.locator('[data-slot="experience-card"]').first();
    await card.getByLabel('Employer / Company').fill('Restorable Corp');
    await card.getByLabel('Role / Title').fill('Engineer');
    await card.getByRole('button', { name: 'Save role details' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved experience role/ }),
    ).toBeVisible();

    await card
      .getByRole('button', { name: /Remove/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('button', { name: /Remove role|Confirm|Remove/ })
      .last()
      .click();
    await expect(page.locator('[data-slot="experience-card"]')).toHaveCount(0);
    const notice = page.locator('[data-slot="undo-removal"]');
    await expect(notice).toContainText('Removed experience role.');
    await notice.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('[data-slot="experience-card"]')).toHaveCount(1);
    await expect(page.locator('[data-slot="experience-card"]').first()).toContainText(
      'Restorable Corp',
    );

    // Custom section
    await nav.getByRole('button', { name: 'Achievements' }).click();
    await page.getByRole('button', { name: 'Add custom section' }).click();
    const custom = page.locator('[data-slot="custom-section-editor"]');
    await custom.getByLabel(/Section title|Heading/i).fill('Open Source');
    await custom.getByRole('button', { name: /Save custom section/i }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved custom section/ }),
    ).toBeVisible();
    await custom.getByRole('button', { name: 'Remove custom section' }).click();
    await expect(nav.getByRole('button', { name: 'Open Source' })).toHaveCount(0);
    await expect(notice).toContainText('Open Source');
    await notice.getByRole('button', { name: 'Undo' }).click();
    await expect(nav.getByRole('button', { name: 'Open Source' })).toBeVisible();

    await page.reload();
    await expect(
      page.locator('[data-slot="editor-section-nav"]').getByRole('button', { name: 'Open Source' }),
    ).toBeVisible();
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Experience' })
      .click();
    await expect(page.locator('[data-slot="experience-card"]').first()).toContainText(
      'Restorable Corp',
    );
  });
});
