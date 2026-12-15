import { describe, expect, it } from 'vitest';
import { formatPageTitle } from './usePageTitle';

describe('formatPageTitle (RF-229)', () => {
  it('formats distinct titles for every route and the 404 page', () => {
    expect(formatPageTitle('Dashboard')).toBe('Dashboard - ResumeForge');
    expect(formatPageTitle('Create resume')).toBe('Create resume - ResumeForge');
    expect(formatPageTitle('Import resume')).toBe('Import resume - ResumeForge');
    expect(formatPageTitle('Editor')).toBe('Editor - ResumeForge');
    expect(formatPageTitle('Templates')).toBe('Templates - ResumeForge');
    expect(formatPageTitle('Settings')).toBe('Settings - ResumeForge');
    expect(formatPageTitle('Page not found')).toBe('Page not found - ResumeForge');
  });

  it('includes the open resume name before Editor and omits blank segments', () => {
    expect(formatPageTitle('Alpha CV', 'Editor')).toBe('Alpha CV - Editor - ResumeForge');
    expect(formatPageTitle('   ', 'Editor')).toBe('Editor - ResumeForge');
    expect(formatPageTitle(null, undefined, 'Editor')).toBe('Editor - ResumeForge');
    expect(formatPageTitle()).toBe('ResumeForge');
  });
});
