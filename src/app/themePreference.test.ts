import { describe, expect, it } from 'vitest';
import { formatThemeLabel, nextThemePreference, parseThemePreference } from './themePreference';

describe('themePreference (RF-171)', () => {
  it('cycles deterministically through system -> light -> dark -> system', () => {
    expect(nextThemePreference('system')).toBe('light');
    expect(nextThemePreference('light')).toBe('dark');
    expect(nextThemePreference('dark')).toBe('system');
  });

  it('parses valid stored values and falls back safely to system on unknown input', () => {
    expect(parseThemePreference('light')).toBe('light');
    expect(parseThemePreference('dark')).toBe('dark');
    expect(parseThemePreference('system')).toBe('system');
    expect(parseThemePreference('neon-purple')).toBe('system');
    expect(parseThemePreference(null)).toBe('system');
    expect(parseThemePreference(undefined)).toBe('system');
  });

  it('formats readable labels for every theme option', () => {
    expect(formatThemeLabel('system')).toBe('System');
    expect(formatThemeLabel('light')).toBe('Light');
    expect(formatThemeLabel('dark')).toBe('Dark');
  });
});
