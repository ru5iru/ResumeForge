import { describe, expect, it } from 'vitest';
import {
  createEmptyProjectEntry,
  createId,
  projectEntrySchema,
  projectsSectionSchema,
  safeHttpUrlSchema,
} from './index';

describe('core project schema', () => {
  it('supports blank draft projects and keeps bullets and technologies strictly separate', () => {
    const draft = createEmptyProjectEntry();
    expect(projectEntrySchema.parse(draft)).toEqual(draft);

    const techId1 = createId();
    const techId2 = createId();
    const bulletId1 = createId();
    const linkId1 = createId();

    const parsed = projectEntrySchema.parse({
      id: createId(),
      title: 'ResumeForge — Local LaTeX Builder',
      description: 'Offline-first browser resume workspace.',
      links: [{ id: linkId1, label: 'Repository', url: 'https://github.com/example/resumeforge' }],
      technologies: [
        { id: techId1, text: 'TypeScript' },
        { id: techId2, text: 'WebAssembly' },
      ],
      bullets: [
        {
          id: bulletId1,
          text: 'Compiles deterministic single-column PDFs locally with zero cloud uploads.',
        },
      ],
    });

    expect(parsed.technologies).toEqual([
      { id: techId1, text: 'TypeScript' },
      { id: techId2, text: 'WebAssembly' },
    ]);
    expect(parsed.bullets).toEqual([
      {
        id: bulletId1,
        text: 'Compiles deterministic single-column PDFs locally with zero cloud uploads.',
      },
    ]);
    // Bullets and technologies remain separate collections without merging
    expect(parsed.bullets).toHaveLength(1);
    expect(parsed.technologies).toHaveLength(2);
  });

  it('validates project links strictly to https/http and rejects unsafe or mailto schemes', () => {
    expect(safeHttpUrlSchema.safeParse('https://example.org/project').success).toBe(true);
    expect(safeHttpUrlSchema.safeParse('http://localhost:4173/demo').success).toBe(true);

    for (const invalidUrl of [
      '',
      'example.org',
      'mailto:alex@example.org',
      'javascript:alert(1)',
      'data:text/html,<script>',
      'file:///C:/resume.pdf',
      'ftp://example.org/app',
      'https://',
      ' https://example.org',
    ]) {
      expect(
        safeHttpUrlSchema.safeParse(invalidUrl).success,
        `expected "${invalidUrl}" to be rejected`,
      ).toBe(false);
    }
  });

  it('rejects duplicate IDs across links, technologies, bullets, and entries, plus extra keys', () => {
    const dupId = createId();

    expect(
      projectEntrySchema.safeParse({
        id: createId(),
        title: 'Demo',
        links: [
          { id: dupId, label: 'A', url: 'https://a.example' },
          { id: dupId, label: 'B', url: 'https://b.example' },
        ],
      }).success,
    ).toBe(false);

    expect(
      projectEntrySchema.safeParse({
        id: createId(),
        title: 'Demo',
        technologies: [
          { id: dupId, text: 'TS' },
          { id: dupId, text: 'React' },
        ],
      }).success,
    ).toBe(false);

    expect(
      projectEntrySchema.safeParse({
        id: createId(),
        title: 'Demo',
        bullets: [
          { id: dupId, text: 'One' },
          { id: dupId, text: 'Two' },
        ],
      }).success,
    ).toBe(false);

    expect(
      projectsSectionSchema.safeParse([
        { id: dupId, title: 'Project A' },
        { id: dupId, title: 'Project B' },
      ]).success,
    ).toBe(false);

    expect(
      projectEntrySchema.safeParse({
        id: createId(),
        title: 'Demo',
        stars: 500,
      }).success,
    ).toBe(false);
  });
});
