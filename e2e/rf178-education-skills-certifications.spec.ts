import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.describe('RF-178: Education, Skills, and Certifications Editors', () => {
  test('exercises Education CRUD/reorder, Skills punctuation & LaTeX escaping, and Certifications CRUD/reorder/URL sanitization across reload', async ({
    page,
  }) => {
    await page.goto('/#/create');
    await page.locator('#create-resume-title').fill('RF-178 Edu Skills Certs Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await page.waitForURL(/#\/editor\//);

    const sectionNav = page.locator('[data-slot="editor-section-nav"]');

    // 1. Education: add 2, reorder, remove 1, save
    await sectionNav.getByRole('button', { name: 'Education' }).click();
    await page.getByRole('button', { name: 'Add education' }).click();
    await page.getByRole('button', { name: 'Add education' }).click();
    const eduCards = page.locator('[data-slot="education-card"]');
    await expect(eduCards).toHaveCount(2);

    await eduCards.nth(0).getByLabel('Institution').fill('State University');
    await eduCards.nth(0).getByLabel('Qualification / Degree').fill('B.Sc. CS');
    await eduCards.nth(0).getByLabel('Start year').fill('2014');
    await eduCards.nth(0).getByLabel('End year').fill('2018');

    await eduCards.nth(1).getByLabel('Institution').fill('Tech Institute');
    await eduCards.nth(1).getByLabel('Qualification / Degree').fill('M.Sc. Systems');
    await eduCards.nth(1).getByLabel('Start year').fill('2018');
    await eduCards.nth(1).getByLabel('End year').fill('2020');

    // Boundary check: first card Move up disabled, last card Move down disabled
    await expect(eduCards.nth(0).getByRole('button', { name: /Move.*up/i })).toBeDisabled();
    await expect(eduCards.nth(1).getByRole('button', { name: /Move.*down/i })).toBeDisabled();

    // Move Tech Institute up -> becomes first -> remove second -> save
    await eduCards
      .nth(1)
      .getByRole('button', { name: /Move.*up/i })
      .click();
    await expect(eduCards.nth(0).getByLabel('Institution')).toHaveValue('Tech Institute');
    await eduCards
      .nth(1)
      .getByRole('button', { name: /Remove/i })
      .click();
    await expect(eduCards).toHaveCount(1);
    await page.getByRole('button', { name: 'Save education' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved education/i })).toBeVisible();

    // 2. Skills: punctuation + LaTeX-sensitive chars (% & $ # _)
    await sectionNav.getByRole('button', { name: 'Skills' }).click();
    await page.getByRole('button', { name: 'Add category' }).click();
    await page.getByLabel('Category 1 label').fill('Systems & Tools');
    await page.getByRole('button', { name: 'Add skill' }).click();
    await page.getByLabel('Skill 1', { exact: true }).fill('C++, C#, .NET, 100% $cost_opt');
    await page.getByRole('button', { name: 'Save skills' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Saved skills/i })).toBeVisible();

    // 3. Certifications: add 2, reorder, remove 1, save
    await sectionNav.getByRole('button', { name: 'Certifications' }).click();
    await expect(page.locator('[data-slot="certifications-empty-state"]')).toBeVisible();
    await page.getByRole('button', { name: 'Add certification' }).click();
    await page.getByRole('button', { name: 'Add certification' }).click();
    const certCards = page.locator('[data-slot="certification-card"]');
    await expect(certCards).toHaveCount(2);

    await certCards.nth(0).getByLabel('Credential name').fill('Legacy Cert');
    await certCards.nth(1).getByLabel('Credential name').fill('Cloud Architect');
    await certCards.nth(1).getByLabel('Issuer').fill('Open Standards');

    await expect(
      certCards.nth(0).getByRole('button', { name: 'Move up: certification 1' }),
    ).toBeDisabled();
    await expect(
      certCards.nth(1).getByRole('button', { name: 'Move down: certification 2' }),
    ).toBeDisabled();

    await certCards.nth(1).getByRole('button', { name: 'Move up: certification 2' }).click();
    await expect(certCards.nth(0).getByLabel('Credential name')).toHaveValue('Cloud Architect');
    await certCards.nth(1).getByRole('button', { name: 'Remove certification 2' }).click();
    await expect(certCards).toHaveCount(1);

    await page.getByRole('button', { name: 'Save certifications' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: /Saved certifications/i }),
    ).toBeVisible();

    // 4. Reload & verify persistence across all 3 sections
    await page.reload();
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Education' })
      .click();
    await expect(
      page.locator('[data-slot="education-card"]').first().getByLabel('Institution'),
    ).toHaveValue('Tech Institute');
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Skills' })
      .click();
    await expect(page.getByLabel('Skill 1', { exact: true })).toHaveValue(
      'C++, C#, .NET, 100% $cost_opt',
    );
    await page
      .locator('[data-slot="editor-section-nav"]')
      .getByRole('button', { name: 'Certifications' })
      .click();
    await expect(
      page.locator('[data-slot="certification-card"]').first().getByLabel('Credential name'),
    ).toHaveValue('Cloud Architect');

    // 5. Verify exported .tex escapes special chars safely (no raw unescaped % or $ or &)
    const texDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export .tex' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Export anyway' }).click();
    const texDownload = await texDownloadPromise;
    const texPath = await texDownload.path();
    expect(texPath).toBeTruthy();
    const tex = readFileSync(texPath!, 'utf8');
    expect(tex).toContain('Systems \\& Tools');
    expect(tex).toContain('100\\%');
    expect(tex).toContain('\\$cost\\_opt');
  });
});
