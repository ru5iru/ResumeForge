import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createId, toCustomSectionKey } from '../../modules/core';
import { createEditorStore } from '../../modules/editor';
import { resumeRepository } from '../../modules/storage';
import {
  addCustomSectionToList,
  addEducationEntry,
  addExperienceBullet,
  addExperienceRole,
  addOptionalItem,
  addProjectBullet,
  addProjectEntry,
  addProjectLink,
  addProjectTechnology,
  addSkillCategory,
  addSkillItem,
  analyzeResumeSuggestions,
  buildLatestDraftDownload,
  buildOrderedSourceOutline,
  createEmptyCertificationRow,
  EditorLayout,
  moveSkillItem,
  reorderEntries,
  reorderExperienceBullets,
  reorderSections,
  toggleSectionVisibility,
  updateSkillCategoryLabel,
  validateAndNormalizeCertificationRows,
  validateAndNormalizeContactForm,
  validateAndNormalizeEducationRows,
  validateAndNormalizeExperienceDetail,
  validateCustomSectionsList,
  validateFormattingSettings,
  validateOptionalItemList,
  validateProjectsSection,
  validateSkillsSection,
  validateSummaryForm,
} from './index';

describe('Structured editor full editing journey integration (RF-084)', () => {
  it('saves, closes, and reopens a fully populated resume preserving every field, ID, visibility, formatting, and ordering', async () => {
    const store = createEditorStore();
    const created = await resumeRepository.create({ title: 'Staff Engineer — Full Journey' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    store.getState().openResume(created.value);
    const token = store.getState().sessionToken;

    const commitPatch = async (patch: Parameters<typeof resumeRepository.update>[2]) => {
      const current = store.getState().document;
      const rev = store.getState().canonicalRevision;
      expect(current).not.toBeNull();
      expect(rev).not.toBeNull();
      store.getState().markSaving(token);
      const res = await resumeRepository.update(current!.id, rev!, patch);
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.error.message);
      store.getState().applySavedDocument(res.value, token);
      return res.value;
    };

    // 1. Contact (RF-068)
    const linkId = createId();
    const contactVal = validateAndNormalizeContactForm({
      fullName: 'Jordan Taylor',
      email: 'jordan@example.invalid',
      phone: '+1 555-0199',
      location: 'Seattle, WA',
      links: [{ id: linkId, label: 'Portfolio', url: 'https://example.invalid/jordan' }],
    });
    expect(contactVal.ok).toBe(true);
    if (!contactVal.ok) return;
    await commitPatch({ contact: contactVal.contact });

    // 2. Multiline Summary (RF-069)
    const summaryVal = validateSummaryForm({
      summary: 'Principal engineer focused on local-first software.\r\n\r\nDeterministic systems.',
    });
    expect(summaryVal.ok).toBe(true);
    if (!summaryVal.ok) return;
    await commitPatch({ summary: summaryVal.summary });

    // 3. Experience list + details + bullets + entry reorder (RF-070, RF-071, RF-072, RF-080)
    const roles = addExperienceRole(addExperienceRole([]));
    const [rawRoleA, rawRoleB] = roles;
    const roleAVal = validateAndNormalizeExperienceDetail(rawRoleA!, {
      company: 'Cascade Labs',
      role: 'Senior Engineer',
      location: 'Portland, OR',
      startYear: '2019',
      startMonth: '1',
      endYear: '2022',
      endMonth: '2',
      current: false,
    });
    const roleBVal = validateAndNormalizeExperienceDetail(rawRoleB!, {
      company: 'Northstar Systems',
      role: 'Staff Engineer',
      location: 'Seattle, WA',
      startYear: '2022',
      startMonth: '3',
      endYear: '',
      endMonth: '',
      current: true,
    });
    expect(roleAVal.ok && roleBVal.ok).toBe(true);
    if (!roleAVal.ok || !roleBVal.ok) return;

    let bulletsB = addExperienceBullet([], 'Second bullet initially.');
    bulletsB = addExperienceBullet(bulletsB, 'First bullet after reorder.');
    bulletsB = reorderExperienceBullets(bulletsB, 1, 0);

    const orderedRoles = reorderEntries(
      [roleAVal.entry, { ...roleBVal.entry, bullets: bulletsB }],
      1,
      0,
    );
    await commitPatch({ experience: orderedRoles });

    // 4. Education with year-only dates (RF-073)
    const [eduRaw] = addEducationEntry([]);
    const eduVal = validateAndNormalizeEducationRows([
      {
        id: eduRaw!.id,
        institution: 'Pacific Institute of Technology',
        qualification: 'B.Sc.',
        field: 'Computer Science',
        startYear: '2015',
        startMonth: '',
        endYear: '2019',
        endMonth: '',
        grade: '3.9 / 4.0',
      },
    ]);
    expect(eduVal.ok).toBe(true);
    if (!eduVal.ok) return;
    await commitPatch({ education: eduVal.entries });

    // 5. Skills preserving punctuation + reorder (RF-074)
    let skillCats = addSkillCategory([]);
    const catId = skillCats[0]!.id;
    skillCats = updateSkillCategoryLabel(skillCats, catId, 'Languages & Tooling');
    skillCats = addSkillItem(skillCats, catId, 'C++');
    skillCats = addSkillItem(skillCats, catId, 'C#');
    skillCats = addSkillItem(skillCats, catId, '.NET');
    skillCats = addSkillItem(skillCats, catId, 'CI/CD');
    skillCats = moveSkillItem(skillCats, catId, 3, 0);
    const skillsVal = validateSkillsSection(skillCats);
    expect(skillsVal.ok).toBe(true);
    if (!skillsVal.ok) return;
    await commitPatch({ skills: skillsVal.skills });

    // 6. Projects with safe links (RF-075)
    let projects = addProjectEntry([]);
    const projId = projects[0]!.id;
    projects = projects.map((p) => ({
      ...p,
      title: 'ResumeForge',
      description: 'Local-first browser resume builder',
    }));
    projects = addProjectLink(projects, projId, 'Source', 'https://example.invalid/rf');
    projects = addProjectTechnology(projects, projId, 'TypeScript');
    projects = addProjectBullet(projects, projId, 'Zero backend or AI dependencies.');
    const projVal = validateProjectsSection(projects);
    expect(projVal.ok).toBe(true);
    if (!projVal.ok) return;
    await commitPatch({ projects: projVal.projects });

    // 7. Certifications with optional date/URL (RF-076)
    const certRow = {
      ...createEmptyCertificationRow(),
      name: 'CKA',
      issuer: 'CNCF',
      issuedYear: '2024',
      url: 'https://example.invalid/cka',
    };
    const certVal = validateAndNormalizeCertificationRows([certRow]);
    expect(certVal.ok).toBe(true);
    if (!certVal.ok) return;
    await commitPatch({ certifications: certVal.entries });

    // 8. Optional & custom sections (RF-077)
    const achVal = validateOptionalItemList('achievements', addOptionalItem([], 'OSS Award 2025'));
    const langVal = validateOptionalItemList('languages', addOptionalItem([], 'English (Native)'));
    const pubVal = validateOptionalItemList('publications', addOptionalItem([], 'Local-First TeX'));
    expect(achVal.ok && langVal.ok && pubVal.ok).toBe(true);
    if (!achVal.ok || !langVal.ok || !pubVal.ok) return;

    const currentDoc = store.getState().document!;
    const addedCustom = addCustomSectionToList(
      currentDoc.customSections,
      currentDoc.sectionOrder,
      currentDoc.hiddenSections,
      'Patents',
    );
    const customId = addedCustom.createdSection!.id;
    const customKey = toCustomSectionKey(customId);
    const populatedCustom = addedCustom.customSections.map((s) =>
      s.id === customId ? { ...s, entries: [{ id: createId(), text: 'US-SYN-999999' }] } : s,
    );
    const customVal = validateCustomSectionsList(populatedCustom);
    expect(customVal.ok).toBe(true);
    if (!customVal.ok) return;

    await commitPatch({
      achievements: achVal.items,
      languages: langVal.items,
      publications: pubVal.items,
      customSections: customVal.customSections,
      sectionOrder: addedCustom.sectionOrder,
      hiddenSections: addedCustom.hiddenSections,
    });

    // 9. Section visibility, section ordering, and formatting settings (RF-078, RF-079, RF-081)
    const preLayoutDoc = store.getState().document!;
    const nextHidden = toggleSectionVisibility(preLayoutDoc.hiddenSections, 'publications');
    const customIdx = preLayoutDoc.sectionOrder.indexOf(customKey);
    const nextOrder = reorderSections(preLayoutDoc.sectionOrder, customIdx, 0);
    const layoutVal = validateFormattingSettings(preLayoutDoc.layout, {
      pageSize: 'Letter',
      fontId: 'charter',
      fontSizePt: '10.5',
      marginMm: '16',
      spacing: 'compact',
    });
    expect(layoutVal.ok).toBe(true);
    if (!layoutVal.ok) return;

    const finalSaved = await commitPatch({
      hiddenSections: nextHidden,
      sectionOrder: nextOrder,
      layout: layoutVal.layout,
    });

    // Draft JSON export & deterministic suggestions (RF-082, RF-083)
    const exportArtifact = buildLatestDraftDownload(finalSaved);
    expect(exportArtifact).not.toBeNull();
    expect(analyzeResumeSuggestions(finalSaved)).toEqual([]);

    // 10. Close session completely and reopen from IndexedDB in a fresh store
    store.getState().resetSession();
    expect(store.getState().document).toBeNull();

    const reopenedResult = await resumeRepository.get(created.value.id);
    expect(reopenedResult.ok).toBe(true);
    if (!reopenedResult.ok) return;

    const freshStore = createEditorStore();
    freshStore.getState().openResume(reopenedResult.value);
    const reopened = freshStore.getState().document!;

    expect(reopened.revision).toBe(finalSaved.revision);
    expect(reopened.contact).toEqual(contactVal.contact);
    expect(reopened.summary).toBe(
      'Principal engineer focused on local-first software.\n\nDeterministic systems.',
    );
    expect(reopened.experience.map((e) => e.id)).toEqual([rawRoleB!.id, rawRoleA!.id]);
    expect(reopened.experience[0]?.bullets.map((b) => b.text)).toEqual([
      'First bullet after reorder.',
      'Second bullet initially.',
    ]);
    expect(reopened.education[0]?.start).toEqual({ year: 2015 });
    expect(reopened.education[0]?.end).toEqual({ year: 2019 });
    expect(reopened.skills[0]?.items.map((i) => i.text)).toEqual(['CI/CD', 'C++', 'C#', '.NET']);
    expect(reopened.projects[0]?.links[0]?.url).toBe('https://example.invalid/rf');
    expect(reopened.certifications[0]?.name).toBe('CKA');
    expect(reopened.publications).toEqual(pubVal.items); // Hidden data strictly preserved
    expect(reopened.customSections[0]?.entries[0]?.text).toBe('US-SYN-999999');
    expect(reopened.sectionOrder[0]).toBe(customKey);
    expect(reopened.hiddenSections).toEqual(['publications']);
    expect(reopened.layout).toEqual(layoutVal.layout);

    // Source outline reflects persisted sectionOrder and omits hidden publications
    const outline = buildOrderedSourceOutline(reopened);
    expect(outline[0]).toEqual({ key: customKey, heading: 'Patents' });
    expect(outline.some((item) => item.key === 'publications')).toBe(false);

    // Full EditorLayout renders reopened document cleanly
    const layoutHtml = renderToStaticMarkup(
      <EditorLayout
        document={reopened}
        canonicalRevision={reopened.revision}
        activeSection="contact"
        saveStatus="saved"
        onSelectSection={() => {}}
        formArea={<div>Active form</div>}
      />,
    );
    expect(layoutHtml).toContain('Staff Engineer — Full Journey');
    expect(layoutHtml).toContain('Patents');
    expect(layoutHtml).toContain('No deterministic warnings found.');
  });
});
