import { describe, expect, it } from 'vitest';
import {
  createEmptyEducationEntry,
  createEmptyExperienceEntry,
  createEmptyProjectEntry,
} from '../../modules/core';
import {
  createEmptyCertificationRow,
  validateAndNormalizeCertificationRows,
} from './certificationsEditorModel';
import { educationEntryToFormRow, validateAndNormalizeEducationRow } from './educationEditorModel';
import {
  experienceEntryToDetailValues,
  validateAndNormalizeExperienceDetail,
} from './experienceDetailModel';
import { validateProjectsSection } from './projectsEditorModel';

describe('RF-230 minimum-field entry validation across sections', () => {
  it('refuses saving an empty Education entry with an inline institution message', () => {
    const emptyRow = educationEntryToFormRow(createEmptyEducationEntry());
    const result = validateAndNormalizeEducationRow(emptyRow);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.institution).toMatch(/institution/i);
    }
  });

  it('refuses saving an empty Experience entry unless employer or role is provided', () => {
    const emptyEntry = createEmptyExperienceEntry();
    const emptyValues = experienceEntryToDetailValues(emptyEntry);
    const emptyResult = validateAndNormalizeExperienceDetail(emptyEntry, emptyValues);
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.fieldErrors.company).toMatch(/employer or role/i);
      expect(emptyResult.fieldErrors.role).toMatch(/role title or employer/i);
    }

    const withRoleOnly = validateAndNormalizeExperienceDetail(emptyEntry, {
      ...emptyValues,
      role: 'Software Engineer',
    });
    expect(withRoleOnly.ok).toBe(true);
  });

  it('refuses saving an empty Project entry with a specific project name message', () => {
    const emptyProject = createEmptyProjectEntry();
    const result = validateProjectsSection([emptyProject]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/project name/i);
    }
  });

  it('refuses saving an empty Certification entry with an inline certification name message', () => {
    const emptyRow = createEmptyCertificationRow();
    const result = validateAndNormalizeCertificationRows([emptyRow]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.rowErrors[0]?.name).toMatch(/certification name/i);
    }
  });
});
