import { expect, test } from '@playwright/test';

test('RF-253: company-first columns are read correctly, can be swapped, and survive an accidental exit', async ({
  page,
}) => {
  await page.goto('/#/import');
  await page
    .getByRole('textbox', { name: /resume text/i })
    .fill(
      'Ada Lovelace\nada@example.invalid\n\nExperience\nAcme Corp\tSenior Engineer\tJan 2020 - Present\n- Built things',
    );
  await page.getByRole('button', { name: 'Parse and review text' }).click();

  const company = page.getByLabel('Experience 1 company');
  const role = page.getByLabel('Experience 1 role');
  await expect(company).toHaveValue('Acme Corp');
  await expect(role).toHaveValue('Senior Engineer');

  await page.getByRole('button', { name: 'Swap company and role for experience 1' }).click();
  await expect(company).toHaveValue('Senior Engineer');
  await expect(role).toHaveValue('Acme Corp');

  const leaving = page.getByRole('dialog', { name: 'You have unsaved changes' });
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(leaving).toContainText('import review has not been saved');
  await expect(leaving.getByRole('button', { name: 'Save and leave' })).toHaveCount(0);
  await leaving.getByRole('button', { name: 'Stay' }).click();
  await expect(company).toHaveValue('Senior Engineer');

  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await leaving.getByRole('button', { name: 'Leave without saving' }).click();
  await expect(page).toHaveURL(/#\/$/);
});
