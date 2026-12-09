import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyProjectEntry, createId, isValidId } from '../../modules/core';
import type { ProjectEntry } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { ProjectsEditor } from './ProjectsEditor';
import {
  addProjectBullet,
  addProjectEntry,
  addProjectLink,
  addProjectTechnology,
  getSafeProjectHref,
  validateProjectsSection,
} from './projectsEditorModel';

describe('ProjectsEditor (RF-075)', () => {
  it('validates and persists repeatable projects, safe links, technologies, and bullets with stable IDs', async () => {
    const created = await resumeRepository.create({ title: 'Projects Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let projects = addProjectEntry([]);
    const projectId = projects[0]!.id;
    expect(isValidId(projectId)).toBe(true);

    projects = projects.map((p) => ({
      ...p,
      title: '  ResumeForge  ',
      description: '  Local-first LaTeX resume builder  ',
    }));
    projects = addProjectLink(projects, projectId, 'GitHub', 'https://example.invalid/resumeforge');
    projects = addProjectTechnology(projects, projectId, 'TypeScript');
    projects = addProjectBullet(projects, projectId, 'Compiled PDFs fully offline in WebAssembly.');

    const linkId = projects[0]!.links[0]!.id;
    const techId = projects[0]!.technologies[0]!.id;
    const bulletId = projects[0]!.bullets[0]!.id;

    const validated = validateProjectsSection(projects);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      projects: validated.projects,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    expect(reloaded.value.projects[0]).toEqual({
      id: projectId,
      title: 'ResumeForge',
      description: 'Local-first LaTeX resume builder',
      links: [{ id: linkId, label: 'GitHub', url: 'https://example.invalid/resumeforge' }],
      technologies: [{ id: techId, text: 'TypeScript' }],
      bullets: [{ id: bulletId, text: 'Compiled PDFs fully offline in WebAssembly.' }],
    });
  });

  it('rejects unsafe project URLs and keeps invalid links strictly inactive in rendered markup', () => {
    expect(getSafeProjectHref('javascript:alert(1)')).toBeNull();
    expect(getSafeProjectHref('data:text/html,xss')).toBeNull();
    expect(getSafeProjectHref('mailto:test@example.invalid')).toBeNull();
    expect(getSafeProjectHref('https://example.invalid/demo')).toBe('https://example.invalid/demo');

    const unsafeProject = {
      ...createEmptyProjectEntry(),
      title: 'Demo',
      links: [
        { id: createId(), label: 'Safe', url: 'https://example.invalid/safe' },
        { id: createId(), label: 'Bad', url: 'javascript:alert(1)' },
      ],
    } as ProjectEntry;

    const validation = validateProjectsSection([unsafeProject]);
    expect(validation.ok).toBe(false);

    const html = renderToStaticMarkup(
      <ProjectsEditor initialEntries={[unsafeProject]} saving={false} onSaveProjects={() => {}} />,
    );

    expect(html).toContain(
      'href="https://example.invalid/safe" target="_blank" rel="noopener noreferrer" data-link-state="active"',
    );
    expect(html).not.toContain('href="javascript:alert(1)"');
    expect(html).toContain('data-link-state="inactive"');
  });
});
