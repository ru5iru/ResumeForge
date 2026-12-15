/**
 * Shared minimum-field entry validation helpers for structured editor sections (RF-230).
 * Keeps inline error wording specific, plain-language, and consistent with RF-218.
 */

export function requireEducationInstitution(institution: string): string | undefined {
  if (institution.trim().length === 0) {
    return 'Enter a school or institution name (for example, University of Moratuwa).';
  }
  return undefined;
}

export function requireExperienceCompanyOrRole(
  company: string,
  role: string,
): { readonly company: string; readonly role: string } | null {
  if (company.trim().length === 0 && role.trim().length === 0) {
    return {
      company: 'Enter an employer or role title (at least one is required).',
      role: 'Enter a role title or employer name (at least one is required).',
    };
  }
  return null;
}

export function requireProjectTitle(title: string): string | undefined {
  if (title.trim().length === 0) {
    return 'Enter a project name (for example, Offline Resume Builder).';
  }
  return undefined;
}

export function requireCertificationName(name: string): string | undefined {
  if (name.trim().length === 0) {
    return 'Enter a certification name (for example, AWS Solutions Architect).';
  }
  return undefined;
}
