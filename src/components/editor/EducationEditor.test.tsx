import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyEducationEntry, isValidId } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { EducationEditor } from './EducationEditor';
import {
  addEducationEntry,
  educationEntryToFormRow,
  removeEducationEntryById,
  validateAndNormalizeEducationRows,
} from './educationEditorModel';

describe('EducationEditor (RF-073)', () => {
  it('retains year-only dates without inventing months and verifies add/remove in IndexedDB', async () => {
    const created = await resumeRepository.create({ title: 'Education Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const twoEntries = addEducationEntry(addEducationEntry(created.value.education));
    expect(twoEntries).toHaveLength(2);
    const [entryA, entryB] = twoEntries;
    expect(isValidId(entryA!.id)).toBe(true);
    expect(isValidId(entryB!.id)).toBe(true);

    const validated = validateAndNormalizeEducationRows([
      {
        id: entryA!.id,
        institution: '  Pacific Institute of Technology  ',
        qualification: '  B.Sc.  ',
        field: '  Computer Science  ',
        startYear: '2018',
        startMonth: '',
        endYear: '2022',
        endMonth: '',
        grade: '3.9 / 4.0',
      },
      {
        id: entryB!.id,
        institution: 'Cascade University',
        qualification: 'M.Sc.',
        field: '',
        startYear: '2022',
        startMonth: '9',
        endYear: '2024',
        endMonth: '5',
        grade: '',
      },
    ]);

    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    // Year-only dates retain exact year with month omitted
    expect(validated.entries[0]?.start).toEqual({ year: 2018 });
    expect(validated.entries[0]?.start?.month).toBeUndefined();
    expect(validated.entries[0]?.end).toEqual({ year: 2022 });
    expect(validated.entries[0]?.end?.month).toBeUndefined();

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      education: validated.entries,
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    // Remove second entry and persist
    const afterRemove = removeEducationEntryById(saved.value.education, entryB!.id);
    const savedAfterRemove = await resumeRepository.update(saved.value.id, saved.value.revision, {
      education: afterRemove,
    });
    expect(savedAfterRemove.ok).toBe(true);
    if (!savedAfterRemove.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    expect(reloaded.value.education).toHaveLength(1);
    expect(reloaded.value.education[0]?.id).toBe(entryA!.id);
    expect(reloaded.value.education[0]?.start).toEqual({ year: 2018 });
    expect(reloaded.value.education[0]?.end).toEqual({ year: 2022 });
  });

  it('rejects reversed education date ranges', () => {
    const entry = createEmptyEducationEntry();
    const result = validateAndNormalizeEducationRows([
      {
        ...educationEntryToFormRow(entry),
        institution: 'Pacific Institute of Technology',
        qualification: 'B.Sc.',
        startYear: '2023',
        endYear: '2020',
      },
    ]);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.rowErrors[0]?.end).toBe('End date cannot precede start date');
    }
  });

  it('renders repeatable education cards with year-only values and add/remove controls', () => {
    const entry = {
      ...createEmptyEducationEntry(),
      institution: 'Pacific Institute of Technology',
      qualification: 'B.Sc.',
      field: 'Computer Science',
      start: { year: 2018 },
      end: { year: 2022 },
    };

    const html = renderToStaticMarkup(
      <EducationEditor initialEntries={[entry]} saving={false} onSaveEducation={() => {}} />,
    );

    expect(html).toContain('data-slot="education-card"');
    expect(html).toContain(`data-entry-id="${entry.id}"`);
    expect(html).toContain('Pacific Institute of Technology');
    expect(html).toContain('value="2018"');
    expect(html).toContain('value="2022"');
    expect(html).toContain('Add education');
    expect(html).toContain('Remove education 1');
  });
});
