import { expect, test, type Page } from '@playwright/test';

async function createBlank(page: Page, title: string): Promise<void> {
  await page.goto('/#/create');
  await page.locator('#create-resume-title').fill(title);
  await page.getByRole('button', { name: 'Create blank resume' }).click();
  await page.waitForURL(/#\/editor\//);
}

test.describe('RF-208: resumes first on the Dashboard', () => {
  test('first run offers blank, import and sample; sample opens the editor in one click', async ({
    page,
  }) => {
    await page.goto('/#/');
    const firstRun = page.locator('[data-slot="first-run"]');
    await expect(firstRun).toBeVisible();
    await expect(firstRun.getByRole('link', { name: 'Create your first resume' })).toBeVisible();
    await expect(firstRun.getByRole('link', { name: 'Import an existing resume' })).toBeVisible();

    // No search or sort controls when there is nothing to search
    await expect(page.locator('[data-slot="resume-filters"]')).toHaveCount(0);

    await firstRun.getByRole('button', { name: 'Try a sample resume' }).click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.getByLabel('Full name', { exact: true })).toHaveValue('Jordan Taylor');

    await page.goto('/#/');
    await expect(
      page.getByRole('heading', { name: 'Sample resume (Jordan Taylor)' }),
    ).toBeVisible();
    await expect(page.locator('[data-slot="first-run"]')).toHaveCount(0);
    // One resume: still no filters; Import stays one click away
    await expect(page.locator('[data-slot="resume-filters"]')).toHaveCount(0);
  });

  test('Import goes straight to the import section, with the empty-text negative path', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('link', { name: 'Import an existing resume' }).click();
    await expect(page).toHaveURL(/#\/create\?import=1/);
    const importSection = page.getByRole('region', { name: /Or paste existing plain text/ });
    await expect(importSection).toBeFocused();
    await expect(page.getByRole('button', { name: 'Parse and review text' })).toBeInViewport();

    await page.getByRole('button', { name: 'Parse and review text' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
  });

  test('the resume list comes before the offline status, and times are local', async ({ page }) => {
    await createBlank(page, 'RF208 Layout');
    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: 'RF208 Layout' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('status').first()).toBeVisible();
    const listTop = (await page.getByRole('heading', { name: 'Your resumes' }).boundingBox())!.y;
    const offlineTop = (await page.getByRole('main').getByRole('status').first().boundingBox())!.y;
    expect(listTop).toBeLessThan(offlineTop);

    const time = page.locator('li time').first();
    await expect(time).not.toContainText('UTC');
    await expect(time).toHaveAttribute('title', /\(UTC\)$/);
    await expect(time).toHaveAttribute('datetime', /Z$/);
  });

  test('searches, shows a no-match state with Clear, and sorts by name', async ({ page }) => {
    for (const title of ['RF208 Zeta', 'RF208 Alpha', 'RF208 José Müller']) {
      await createBlank(page, title);
    }
    await page.goto('/#/');
    const filters = page.locator('[data-slot="resume-filters"]');
    await expect(filters).toBeVisible();

    const headings = page.locator('ul[aria-label="Saved resumes"] h3');
    await expect(headings).toHaveCount(3);
    // Most recently updated first
    await expect(headings.first()).toHaveText('RF208 José Müller');

    await filters.getByLabel('Sort by').selectOption('name-asc');
    await expect(headings).toHaveText(['RF208 Alpha', 'RF208 José Müller', 'RF208 Zeta']);

    const search = filters.getByLabel('Search resumes');
    await search.fill('  müller ');
    await expect(headings).toHaveText(['RF208 José Müller']);
    await expect(page.getByText('1 of 3 shown')).toBeVisible();

    await search.fill('nothing like this');
    await expect(page.locator('[data-slot="no-matches"]')).toContainText('No resumes match');
    await expect(page.locator('[data-slot="first-run"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toHaveValue('');
    await expect(headings).toHaveCount(3);

    // Opening a filtered resume is one click
    await search.fill('alpha');
    await page.getByRole('link', { name: 'Open editor' }).click();
    await page.waitForURL(/#\/editor\//);
    await expect(page.locator('[data-slot="editor-resume-title"]')).toHaveText('RF208 Alpha');
  });
});
