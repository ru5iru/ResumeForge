import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyExperienceEntry, createId } from '../../modules/core';
import { resumeRepository } from '../../modules/storage';
import { ExperienceDetailForm } from './ExperienceDetailForm';
import { validateAndNormalizeExperienceDetail } from './experienceDetailModel';

describe('ExperienceDetailForm (RF-071)', () => {
  it('validates and saves employer, role, location, and dates while preserving entry ID and bullets', async () => {
    const created = await resumeRepository.create({ title: 'Experience Detail Test' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const existingBullet = { id: createId(), text: 'Reduced build latency by 42%.' };
    const baseEntry = {
      ...createEmptyExperienceEntry(),
      bullets: [existingBullet],
    };

    const validated = validateAndNormalizeExperienceDetail(baseEntry, {
      company: '  Northstar Systems  ',
      role: '  Staff Engineer  ',
      location: '  Seattle, WA  ',
      startYear: '2022',
      startMonth: '3',
      endYear: '',
      endMonth: '',
      current: true,
    });

    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    expect(validated.entry).toEqual({
      id: baseEntry.id,
      company: 'Northstar Systems',
      role: 'Staff Engineer',
      location: 'Seattle, WA',
      start: { year: 2022, month: 3 },
      current: true,
      bullets: [existingBullet],
    });

    const saved = await resumeRepository.update(created.value.id, created.value.revision, {
      experience: [validated.entry],
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const reloaded = await resumeRepository.get(created.value.id);
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    expect(reloaded.value.experience[0]).toEqual(validated.entry);
  });

  it('rejects reversed chronology and current-role entries that also set an end date', () => {
    const baseEntry = createEmptyExperienceEntry();

    const reversed = validateAndNormalizeExperienceDetail(baseEntry, {
      company: 'Cascade Labs',
      role: 'Engineer',
      location: '',
      startYear: '2024',
      startMonth: '6',
      endYear: '2023',
      endMonth: '1',
      current: false,
    });
    expect(reversed.ok).toBe(false);
    if (!reversed.ok) {
      expect(reversed.fieldErrors.end).toBe('End date cannot precede start date');
    }

    const currentWithEnd = validateAndNormalizeExperienceDetail(baseEntry, {
      company: 'Cascade Labs',
      role: 'Engineer',
      location: '',
      startYear: '2022',
      startMonth: '',
      endYear: '2025',
      endMonth: '',
      current: true,
    });
    expect(currentWithEnd.ok).toBe(false);
    if (!currentWithEnd.ok) {
      expect(currentWithEnd.fieldErrors.end).toBe('Current role cannot have an end date');
    }
  });

  it('renders employer, role, location, date fields, and shows chronology/current-role validation errors', () => {
    const invalidCurrentEntry = {
      ...createEmptyExperienceEntry(),
      company: 'Northstar Systems',
      role: 'Staff Engineer',
      start: { year: 2022, month: 3 },
      end: { year: 2025, month: 1 },
      current: true,
    };

    const html = renderToStaticMarkup(
      <ExperienceDetailForm entry={invalidCurrentEntry} saving={false} onSaveEntry={() => {}} />,
    );

    expect(html).toContain('Employer / Company');
    expect(html).toContain('Role / Title');
    expect(html).toContain('Location');
    expect(html).toContain('I currently work in this role');
    expect(html).toContain('Current role cannot have an end date');

    const reversedEntry = {
      ...createEmptyExperienceEntry(),
      company: 'Northstar Systems',
      role: 'Staff Engineer',
      start: { year: 2025, month: 1 },
      end: { year: 2023, month: 6 },
      current: false,
    };
    const reversedHtml = renderToStaticMarkup(
      <ExperienceDetailForm entry={reversedEntry} saving={false} onSaveEntry={() => {}} />,
    );
    expect(reversedHtml).toContain('End date cannot precede start date');
  });
});
