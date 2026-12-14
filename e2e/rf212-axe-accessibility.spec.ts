import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const THEMES = ['light', 'dark'] as const;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function expectNoViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 4).map((node) => ({
      target: node.target,
      html: node.html.slice(0, 220),
      summary: node.failureSummary?.split('\n').slice(0, 3).join(' | '),
    })),
  }));
  expect(summary, `${label}: axe violations\n${JSON.stringify(summary, null, 2)}`).toEqual([]);
}

for (const theme of THEMES) {
  test.describe(`RF-212: axe on every route (${theme} theme)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => {
        window.localStorage.setItem('resumeforge:theme', value);
      }, theme);
    });

    test('static routes, the empty Dashboard and the not-found page', async ({ page }) => {
      for (const route of [
        '/#/',
        '/#/create',
        '/#/import',
        '/#/templates',
        '/#/settings',
        '/#/nope',
      ]) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expectNoViolations(page, `${theme} ${route}`);
      }
    });

    test('Dashboard with resumes, the import review step, and every editor view', async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.goto('/#/');
      await page
        .getByRole('button', { name: 'Try a sample resume' })
        .or(page.getByRole('link', { name: 'Try a sample resume' }))
        .first()
        .click();
      await page.waitForURL(/#\/editor\//);
      await expect(page.getByRole('tab', { name: 'Content' })).toBeVisible();
      await page.waitForLoadState('networkidle');

      await expectNoViolations(page, `${theme} editor Content`);
      const nav = page.locator('[data-slot="editor-section-nav"]');
      for (const name of [
        'Experience',
        'Education',
        'Skills',
        'Projects',
        'Certifications',
        'Achievements',
      ]) {
        await nav.getByRole('button', { name }).click();
        await expectNoViolations(page, `${theme} editor ${name}`);
      }
      await page.getByRole('tab', { name: 'Design' }).click();
      await expectNoViolations(page, `${theme} editor Design`);

      await page.getByRole('tab', { name: 'Content' }).click();
      // LaTeX source (CodeMirror) is open by default in the preview column
      await expect(page.locator('.cm-editor').first()).toBeVisible();
      await expectNoViolations(page, `${theme} editor with LaTeX source`);

      await page.goto('/#/');
      await expect(page.getByRole('heading', { name: /Sample resume/ })).toBeVisible();
      await expectNoViolations(page, `${theme} Dashboard with a resume`);

      await page.goto('/#/import');
      await page
        .locator('#raw-resume-text')
        .fill('Pat Example\npat@example.invalid\n\nExperience\nEngineer - Acme\n- Built things');
      await page.getByRole('button', { name: 'Parse and review text' }).click();
      await expect(page.locator('#review-resume-title')).toBeVisible();
      await expectNoViolations(page, `${theme} import review`);
    });

    test('compiled preview and ATS results, version history, dialogs, and the narrow Preview tab', async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await page.goto('/#/create');
      await page.locator('#create-resume-title').fill('Axe Dialog Resume');
      await page.getByRole('button', { name: 'Create blank resume' }).click();
      await page.waitForURL(/#\/editor\//);
      await page.getByLabel('Full name', { exact: true }).fill('Axe Person');
      await page.getByRole('button', { name: 'Save contact' }).click();
      await expect(page.getByRole('status').filter({ hasText: /Saved contact/ })).toBeVisible();

      // Compiled PDF viewer and ATS results
      await page.getByRole('button', { name: 'Compile PDF' }).click();
      await expect(page.locator('[data-slot="pdf-viewer"]')).toBeVisible({ timeout: 120_000 });
      await expect(page.getByRole('button', { name: 'Export PDF' })).toBeEnabled({
        timeout: 120_000,
      });
      await page.waitForLoadState('networkidle');
      await expectNoViolations(page, `${theme} compiled preview and ATS`);

      // Version history with one saved version
      await page.locator('[data-slot="version-history-disclosure"] summary').click();
      await expectNoViolations(page, `${theme} version history`);

      // Editor rename dialog
      await page
        .getByRole('button', { name: /^Rename/ })
        .first()
        .click();
      await expect(page.getByRole('dialog', { name: 'Rename resume' })).toBeVisible();
      await expectNoViolations(page, `${theme} rename dialog`);
      await page.keyboard.press('Escape');

      // Dashboard delete confirmation
      await page.goto('/#/');
      await page
        .getByRole('button', { name: /^Delete/ })
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoViolations(page, `${theme} delete dialog`);
      await page.keyboard.press('Escape');

      // Narrow screen: the Preview tab
      await page.setViewportSize({ width: 390, height: 800 });
      await page
        .getByRole('link', { name: /Axe Dialog Resume|Open|Edit/ })
        .first()
        .click();
      await page.waitForURL(/#\/editor\//);
      await page.getByRole('tab', { name: 'Preview' }).click();
      await expectNoViolations(page, `${theme} mobile Preview tab`);
      await page.getByRole('tab', { name: 'Design' }).click();
      await expectNoViolations(page, `${theme} mobile Design tab`);
    });
  });
}
