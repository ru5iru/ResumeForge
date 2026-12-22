import { expect, test } from '@playwright/test';

test.describe('RF-289: Per-resume document language setting', () => {
  test('switches language in Design tab, compiles all 5 languages in real BusyTeX with accented headings and labels', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/#/create');

    // 1. UI verification: create resume, switch Document language to French in Design tab, save & reload
    await page.getByLabel('Resume title').fill('Multilingual Resume');
    await page.getByRole('button', { name: 'Create blank resume' }).click();
    await expect(page).toHaveURL(/#\/editor\/.+$/);

    await page.getByRole('tab', { name: 'Design' }).click();
    const langSelect = page.getByLabel('Document language');
    await expect(langSelect).toHaveValue('en');
    await langSelect.selectOption('fr');
    await page.getByRole('button', { name: 'Save formatting' }).click();
    // Wait for the save to finish; reloading earlier raced the IndexedDB write under load.
    await expect(page.getByText('Saved formatting settings')).toBeVisible();

    await page.reload();
    await page.getByRole('tab', { name: 'Design' }).click();
    await expect(page.getByLabel('Document language')).toHaveValue('fr');

    // 2. Real BusyTeX compilation & PDF.js text extraction for all 5 languages with accented strings
    const outcomes = await page.evaluate(async () => {
      const { createBusyTexCompilerAdapter } = await import('/src/modules/compiler/index.ts');
      const { renderClassicTemplate } = await import('/src/modules/templates/classicTemplate.ts');
      const { extractPdfTextByPage } = await import('/src/modules/validation/pdfTextExtractor.ts');
      const { createEmptyResumeDocument } = await import('/src/modules/core/index.ts');

      const base = createEmptyResumeDocument('RF-289 Language Compile Probe');
      base.contact.fullName = 'Jordan Taylor';
      base.summary = 'Reliable offline engineering.';
      base.experience = [
        {
          id: '00000000-0000-4000-8000-000000000201',
          company: 'Northstar Systems',
          role: 'Engineer',
          start: { year: 2022, month: 3 },
          current: true,
          bullets: [{ id: '00000000-0000-4000-8000-000000000202', text: 'Built local compiler.' }],
        },
      ];
      base.education = [
        {
          id: '00000000-0000-4000-8000-000000000203',
          institution: 'Pacific Institute',
          qualification: 'B.S.',
          field: 'CS',
          grade: '3.9',
          start: { year: 2018, month: 2 },
          end: { year: 2021, month: 12 },
        },
      ];
      base.projects = [
        {
          id: '00000000-0000-4000-8000-000000000204',
          title: 'ResumeForge',
          technologies: [{ id: '00000000-0000-4000-8000-000000000210', text: 'TypeScript' }],
          links: [],
          bullets: [],
        },
      ];
      base.volunteer = [
        {
          id: '00000000-0000-4000-8000-000000000205',
          organization: 'Open Docs',
          role: 'Mentor',
          start: { year: 2023, month: 8 },
          current: true,
          bullets: [],
        },
      ];

      const adapter = createBusyTexCompilerAdapter({
        workerUrl: '/compiler/worker.js',
        initTimeoutMs: 90_000,
      });
      const out: Record<string, { status: string; text: string }> = {};
      try {
        await adapter.initialize();
        for (const lang of ['en', 'es', 'fr', 'de', 'pt'] as const) {
          const rendered = renderClassicTemplate({
            ...base,
            layout: { ...base.layout, language: lang },
          });
          const res = await adapter.compile({
            jobId: `rf289-${lang}`,
            source: rendered.source,
            timeoutMs: 45_000,
          });
          let text = '';
          if (res.status === 'success') {
            const ext = await extractPdfTextByPage(res.pdf);
            text = ext.ok ? ext.extracted.fullText : '';
          }
          out[lang] = { status: res.status, text };
        }
      } finally {
        adapter.dispose();
      }
      return out;
    });

    expect(outcomes.en?.status).toBe('success');
    expect(outcomes.en?.text).toContain('Experience');
    expect(outcomes.en?.text).toContain('Present');

    expect(outcomes.es?.status).toBe('success');
    expect(outcomes.es?.text).toContain('Educación');
    expect(outcomes.es?.text).toContain('Calificación');
    expect(outcomes.es?.text).toContain('Tecnologías');
    expect(outcomes.es?.text).toContain('Actualidad');

    expect(outcomes.fr?.status).toBe('success');
    expect(outcomes.fr?.text).toContain('Expérience');
    expect(outcomes.fr?.text).toContain('Présent');
    expect(outcomes.fr?.text).toContain('Févr');
    expect(outcomes.fr?.text).toContain('Août');
    expect(outcomes.fr?.text).toContain('Bénévolat et leadership');

    expect(outcomes.de?.status).toBe('success');
    expect(outcomes.de?.text).toContain('Berufserfahrung');
    expect(outcomes.de?.text).toContain('Mär');
    expect(outcomes.de?.text).toContain('Heute');
    expect(outcomes.de?.text).toContain('Ehrenamt & Führung');

    expect(outcomes.pt?.status).toBe('success');
    expect(outcomes.pt?.text).toContain('Experiência');
    expect(outcomes.pt?.text).toContain('Formação');
    expect(outcomes.pt?.text).toContain('Atual');
  });
});
