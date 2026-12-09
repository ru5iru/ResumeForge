import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyExperienceEntry, isValidId } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { ExperienceList } from './ExperienceList';
import {
  addExperienceRole,
  formatExperienceCardTitle,
  removeExperienceRoleById,
} from './experienceListModel';

describe('ExperienceList (RF-070)', () => {
  it('adds and removes experience roles with stable canonical IDs persisted in IndexedDB', async () => {
    const created = await resumeRepository.create({ title: 'Experience List Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const afterFirst = addExperienceRole(created.value.experience);
    expect(afterFirst).toHaveLength(1);
    const firstId = afterFirst[0]!.id;
    expect(isValidId(firstId)).toBe(true);

    const afterSecond = addExperienceRole(afterFirst);
    expect(afterSecond).toHaveLength(2);
    const secondId = afterSecond[1]!.id;
    expect(isValidId(secondId)).toBe(true);
    expect(secondId).not.toBe(firstId);
    // Existing role ID remains strictly unchanged
    expect(afterSecond[0]!.id).toBe(firstId);

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      experience: afterSecond,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const afterRemoveFirst = removeExperienceRoleById(saved.value.experience, firstId);
    expect(afterRemoveFirst).toHaveLength(1);
    expect(afterRemoveFirst[0]!.id).toBe(secondId);

    const savedAfterRemove = await resumeRepository.update(saved.value.id, saved.value.revision, {
      experience: afterRemoveFirst,
    });
    expect(savedAfterRemove.ok).toBe(true);
    if (!savedAfterRemove.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    expect(reloaded.value.experience.map((e) => e.id)).toEqual([secondId]);
  });

  it('renders role cards with stable data-entry-id attributes and an accessible remove confirmation dialog', () => {
    const roleA = {
      ...createEmptyExperienceEntry(),
      company: 'Northstar Systems',
      role: 'Staff Engineer',
      start: { year: 2022, month: 3 },
      current: true,
    };
    const roleB = {
      ...createEmptyExperienceEntry(),
      company: 'Cascade Labs',
      role: 'Senior Engineer',
    };

    expect(formatExperienceCardTitle(roleA, 0)).toBe('Staff Engineer — Northstar Systems');

    const html = renderToStaticMarkup(
      <ExperienceList
        entries={[roleA, roleB]}
        saving={false}
        initialPendingDeleteId={roleA.id}
        onAddRole={() => {}}
        onRemoveRole={() => {}}
      />,
    );

    expect(html).toContain(`data-entry-id="${roleA.id}"`);
    expect(html).toContain(`data-entry-id="${roleB.id}"`);
    expect(html).toContain('Staff Engineer — Northstar Systems');
    expect(html).toContain('Mar 2022 – Present');
    expect(html).toContain('Remove experience role?');
    expect(html).toContain('Confirm remove');
    expect(html).toContain('Cancel');
  });
});
