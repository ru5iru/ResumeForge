import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { resumeRepository } from '../../modules/storage';
import {
  countColors,
  describeColorContrast,
  isDarkBackground,
  layoutSettingsToFormValues,
  normalizeHexInput,
  restoreDefaultFormattingSettings,
  validateFormattingSettings,
  withOptionalLayoutKeysCleared,
} from './formattingSettingsModel';

const BASE_VALUES = {
  pageSize: 'A4',
  fontId: 'lmodern',
  fontSizePt: '11',
  marginMm: '20',
  spacing: 'normal',
  accent: 'none',
  language: 'en',
  dateStyle: 'mon-yyyy',
};

describe('normalizeHexInput', () => {
  it('trims, upper-cases and adds a missing hash', () => {
    expect(normalizeHexInput(' #1a2b3c ')).toBe('#1A2B3C');
    expect(normalizeHexInput('1a2b3c')).toBe('#1A2B3C');
    expect(normalizeHexInput('')).toBe('');
    expect(normalizeHexInput('blue')).toBe('BLUE');
  });
});

describe('colour validation in the form model', () => {
  it('saves a valid scheme as normalised layout colours', async () => {
    const created = await resumeRepository.create({ title: 'Colours' });
    if (!created.ok) throw new Error('create failed');
    const result = validateFormattingSettings(created.value.layout, {
      ...BASE_VALUES,
      colors: { background: 'faf7f0', text: '#222222', heading: '' },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.layout.colors).toEqual({ background: '#FAF7F0', text: '#222222' });
    }
  });

  it('maps contrast and format failures onto the colour fields and accent', async () => {
    const created = await resumeRepository.create({ title: 'Colours 2' });
    if (!created.ok) throw new Error('create failed');
    const low = validateFormattingSettings(created.value.layout, {
      ...BASE_VALUES,
      colors: { text: '#CCCCCC' },
    });
    expect(low.ok).toBe(false);
    if (!low.ok) expect(low.fieldErrors.colors?.text).toContain('4.5:1');

    const bad = validateFormattingSettings(created.value.layout, {
      ...BASE_VALUES,
      colors: { heading: 'red' },
    });
    if (bad.ok) throw new Error('expected failure');
    expect(bad.fieldErrors.colors?.heading).toContain('six-digit hex');

    const accent = validateFormattingSettings(created.value.layout, {
      ...BASE_VALUES,
      accent: 'navy',
      colors: { background: '#20242A', text: '#FFFFFF' },
    });
    if (accent.ok) throw new Error('expected failure');
    expect(accent.fieldErrors.accent).toContain('navy accent');
  });

  it('keeps the stored colours when the form values omit them', async () => {
    const created = await resumeRepository.create({ title: 'Colours 3' });
    if (!created.ok) throw new Error('create failed');
    const layout = { ...created.value.layout, colors: { background: '#FAF7F0' } };
    const values = layoutSettingsToFormValues(layout);
    expect(values.colors).toEqual({ background: '#FAF7F0' });
    const withoutColors = { ...values };
    delete withoutColors.colors;
    const result = validateFormattingSettings(layout, withoutColors);
    expect(result.ok && result.layout.colors).toEqual({ background: '#FAF7F0' });
  });
});

describe('clearing colours persists', () => {
  it('uses an explicit undefined so the shallow layout merge drops them', async () => {
    const created = await resumeRepository.create({ title: 'Clear colours' });
    if (!created.ok) throw new Error('create failed');
    const withColors = await resumeRepository.update(created.value.id, created.value.revision, {
      layout: { ...created.value.layout, colors: { background: '#FAF7F0', text: '#222222' } },
    });
    if (!withColors.ok) throw new Error('update failed');
    expect(withColors.value.layout.colors).toEqual({ background: '#FAF7F0', text: '#222222' });

    const cleared = validateFormattingSettings(withColors.value.layout, {
      ...BASE_VALUES,
      colors: {},
    });
    if (!cleared.ok) throw new Error('validate failed');
    const patch = withOptionalLayoutKeysCleared(withColors.value.layout, cleared.layout);
    expect('colors' in patch && patch.colors === undefined).toBe(true);
    const saved = await resumeRepository.update(withColors.value.id, withColors.value.revision, {
      layout: patch,
    });
    if (!saved.ok) throw new Error('save failed');
    expect(saved.value.layout.colors).toBeUndefined();
  });

  it('Restore defaults removes colours too', async () => {
    const created = await resumeRepository.create({ title: 'Restore' });
    if (!created.ok) throw new Error('create failed');
    const layout = { ...created.value.layout, colors: { text: '#222222' } };
    const restored = restoreDefaultFormattingSettings(layout);
    expect('colors' in restored && restored.colors === undefined).toBe(true);
  });
});

describe('live readouts', () => {
  it('reports ratios only for valid values', () => {
    expect(describeColorContrast({})).toEqual([]);
    expect(describeColorContrast({ text: 'zzz' })).toEqual([]);
    const [text] = describeColorContrast({ background: '#14213D', text: '#F5F5F5' });
    expect(text?.ok).toBe(true);
    expect(describeColorContrast({ text: '#CCCCCC' })[0]?.ok).toBe(false);
    expect(describeColorContrast({ heading: '#14365D' }).map((r) => r.key)).toEqual(['heading']);
  });
  it('flags dark backgrounds and counts set colours', () => {
    expect(isDarkBackground({ background: '#14213D' })).toBe(true);
    expect(isDarkBackground({ background: '#FAF7F0' })).toBe(false);
    expect(countColors({ background: '#FFFFFF', text: ' ', heading: '' })).toBe(1);
  });
});
