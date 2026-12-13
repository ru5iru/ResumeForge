import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createEmptyCertificationEntry,
  createEmptyEducationEntry,
  createEmptyExperienceEntry,
  createEmptyProjectEntry,
  createId,
} from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { CertificationsEditor } from './CertificationsEditor';
import { EducationEditor } from './EducationEditor';
import { moveEntryById, reorderEntries } from './entryOrderModel';
import { ExperienceList } from './ExperienceList';
import { ProjectsEditor } from './ProjectsEditor';

describe('Entry ordering (RF-080)', () => {
  it('reorders experience, education, project, and certification entries with stable IDs and zero accidental field edits', async () => {
    const created = await resumeRepository.create({ title: 'Entry Ordering Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const exp1 = {
      ...createEmptyExperienceEntry(),
      company: 'Alpha Corp',
      role: 'Staff Engineer',
      bullets: [{ id: createId(), text: 'Built deterministic parser.' }],
    };
    const exp2 = {
      ...createEmptyExperienceEntry(),
      company: 'Beta Labs',
      role: 'Senior Engineer',
      bullets: [{ id: createId(), text: 'Shipped local IndexedDB store.' }],
    };

    const edu1 = {
      ...createEmptyEducationEntry(),
      institution: 'State University',
      qualification: 'B.Sc.',
      start: { year: 2016 },
      end: { year: 2020 },
    };
    const edu2 = {
      ...createEmptyEducationEntry(),
      institution: 'Tech Institute',
      qualification: 'M.Sc.',
      start: { year: 2020 },
      end: { year: 2022 },
    };

    const proj1 = { ...createEmptyProjectEntry(), title: 'Project One' };
    const proj2 = { ...createEmptyProjectEntry(), title: 'Project Two' };

    const cert1 = { ...createEmptyCertificationEntry(), name: 'Cert One' };
    const cert2 = { ...createEmptyCertificationEntry(), name: 'Cert Two' };

    const reorderedExp = reorderEntries([exp1, exp2], 1, 0);
    const reorderedEdu = moveEntryById([edu1, edu2], edu2.id, 'up');
    const reorderedProj = moveEntryById([proj1, proj2], proj1.id, 'down');
    const reorderedCert = reorderEntries([cert1, cert2], 0, 1);

    // Out-of-bounds is a safe no-op
    expect(reorderEntries([exp1, exp2], 0, -1)).toEqual([exp1, exp2]);
    expect(moveEntryById([exp1, exp2], 'nonexistent', 'up')).toEqual([exp1, exp2]);

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      experience: reorderedExp,
      education: reorderedEdu,
      projects: reorderedProj,
      certifications: reorderedCert,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;

    // Exact objects & stable IDs preserved in new order with zero field mutations
    expect(reloaded.value.experience).toEqual([exp2, exp1]);
    expect(reloaded.value.education).toEqual([edu2, edu1]);
    expect(reloaded.value.projects).toEqual([proj2, proj1]);
    expect(reloaded.value.certifications).toEqual([cert2, cert1]);
  });

  it('renders accessible Move up and Move down entry controls across repeatable editors', () => {
    const exp1 = { ...createEmptyExperienceEntry(), company: 'Alpha', role: 'Lead' };
    const exp2 = { ...createEmptyExperienceEntry(), company: 'Beta', role: 'Engineer' };
    const expHtml = renderToStaticMarkup(
      <ExperienceList
        entries={[exp1, exp2]}
        saving={false}
        onAddRole={() => {}}
        onRemoveRole={() => {}}
        onReorderRole={() => {}}
      />,
    );
    expect(expHtml).toContain('aria-label="Move up: Lead — Alpha"');
    expect(expHtml).toContain('aria-label="Move down: Engineer — Beta"');

    const eduHtml = renderToStaticMarkup(
      <EducationEditor
        initialEntries={[createEmptyEducationEntry(), createEmptyEducationEntry()]}
        saving={false}
        onSaveEducation={() => {}}
      />,
    );
    expect(eduHtml).toContain('aria-label="Move up: education 1"');
    expect(eduHtml).toContain('aria-label="Move down: education 2"');

    const projHtml = renderToStaticMarkup(
      <ProjectsEditor
        initialEntries={[createEmptyProjectEntry(), createEmptyProjectEntry()]}
        saving={false}
        onSaveProjects={() => {}}
      />,
    );
    expect(projHtml).toContain('aria-label="Move up: project 1"');
    expect(projHtml).toContain('aria-label="Move down: project 2"');

    const certHtml = renderToStaticMarkup(
      <CertificationsEditor
        initialEntries={[createEmptyCertificationEntry(), createEmptyCertificationEntry()]}
        saving={false}
        onSaveCertifications={() => {}}
      />,
    );
    expect(certHtml).toContain('aria-label="Move up: certification 1"');
    expect(certHtml).toContain('aria-label="Move down: certification 2"');
  });
});
