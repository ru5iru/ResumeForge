import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-290: Date style option (Mon YYYY / MM/YYYY)', () => {
  test('switches date style in Design tab, persists across reload, and formats generated LaTeX dates as MM/YYYY', async ({
    page,
  }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: 'Try a sample resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    // Switch Date style to MM/YYYY and save
    await page.getByRole('tab', { name: 'Design' }).click();
    const dateStyleSelect = page.getByLabel('Date style');
    await expect(dateStyleSelect).toHaveValue('mon-yyyy');
    await dateStyleSelect.selectOption('mm-yyyy');
    await page.getByRole('button', { name: 'Save formatting' }).click();
    await expect(page.getByText('Saved formatting settings')).toBeVisible();

    // Reload and confirm persistence
    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    await expect(page.getByLabel('Date style')).toHaveValue('mm-yyyy');

    // Download .tex and verify MM/YYYY appears for sample experience dates
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    const dl = await downloadPromise;
    const dlPath = await dl.path();
    expect(dlPath).toBeTruthy();
    const tex = readFileSync(dlPath!, 'utf8');
    expect(tex).toContain('01/2022 -- Present');
    expect(tex).toContain('06/2019 -- 12/2021');
  });
});
