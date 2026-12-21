import { expect, test } from '@playwright/test';

test.describe('RF-227: Guide the first resume', () => {
  test('updates checklist progress from 0 to 5 across Contact, Experience, Education, Preview, and Export, and opens an isolated sample resume', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('First Guided Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    const checklist = page.locator('[data-slot="first-resume-checklist"]');
    await expect(checklist).toBeVisible();
    await expect(checklist.locator('[data-slot="checklist-progress"]')).toContainText(
      '0 of 5 complete',
    );
    await expect(checklist.locator('[data-slot="checklist-next-step"]')).toContainText(
      'Next step (Contact)',
    );

    // 1. Contact
    await page.getByLabel('Full name').fill('Priya Fernando');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(checklist.locator('[data-slot="checklist-progress"]')).toContainText(
      '1 of 5 complete',
    );
    await expect(checklist.locator('[data-slot="checklist-next-step"]')).toContainText(
      'Next step (Experience)',
    );

    // 2. Click Experience step in checklist -> add role
    await checklist.locator('[data-checklist-step="experience"]').click();
    await page.getByRole('button', { name: 'Add role' }).click();
    await expect(checklist.locator('[data-slot="checklist-progress"]')).toContainText(
      '2 of 5 complete',
    );
    await expect(checklist.locator('[data-slot="checklist-next-step"]')).toContainText(
      'Next step (Education)',
    );

    // 3. Click Education step in checklist -> add education entry and save
    await checklist.locator('[data-checklist-step="education"]').click();
    await page.getByRole('button', { name: 'Add education' }).click();
    await page.getByLabel('Institution').first().fill('University of Colombo');
    await page.getByRole('button', { name: 'Save education' }).click();
    await expect(checklist.locator('[data-slot="checklist-progress"]')).toContainText(
      '3 of 5 complete',
    );
    await expect(checklist.locator('[data-slot="checklist-next-step"]')).toContainText(
      'Next step (Preview)',
    );

    // 4. Compile PDF preview
    await page.getByRole('button', { name: 'Compile PDF' }).click();
    const exportPdfBtn = page.getByRole('button', { name: 'Export PDF' });
    await expect(exportPdfBtn).toBeEnabled({ timeout: 55_000 });
    await expect(checklist.locator('[data-slot="checklist-progress"]')).toContainText(
      '4 of 5 complete',
    );
    await expect(checklist.locator('[data-slot="checklist-next-step"]')).toContainText(
      'Next step (Export)',
    );

    // 5. Export PDF
    const downloadPromise = page.waitForEvent('download');
    await exportPdfBtn.click();
    await downloadPromise;
    await expect(checklist.locator('[data-slot="checklist-progress"]')).toContainText(
      '5 of 5 complete',
    );
    await expect(checklist.locator('[data-slot="checklist-next-step"]')).toContainText(
      'All 5 steps complete',
    );

    // 6. Hide checklist persists across reload
    await checklist.getByRole('button', { name: 'Hide checklist' }).click();
    await expect(checklist).toHaveCount(0);
    await page.reload();
    await expect(checklist).toHaveCount(0);

    // 7. Create another resume and try the sample resume: never mixes with user data
    await page.goto('/#/create');
    await page.getByLabel('Resume title').fill('User Own Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);
    const userResumeUrl = page.url();

    // The checklist no longer repeats the sample shortcut; it lives on the Create page.
    await expect(
      page.locator('[data-slot="first-resume-checklist"]').getByRole('button', {
        name: 'Try a sample resume',
      }),
    ).toHaveCount(0);
    await page.goto('/#/create');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).not.toHaveURL(userResumeUrl);
    await expect(page.locator('[data-slot="editor-resume-title"]')).toContainText('Sample resume');

    // Dashboard lists user resumes and sample resume separately
    await page.goto('/#/');
    await expect(page.getByText('First Guided Resume')).toBeVisible();
    await expect(page.getByText('User Own Resume')).toBeVisible();
    await expect(page.getByText('Sample resume (Jordan Taylor)')).toBeVisible();
  });
});
