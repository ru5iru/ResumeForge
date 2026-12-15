import type { ValidationStatus } from '../../modules/core';

export const FORBIDDEN_ATS_CLAIM_PATTERNS: readonly RegExp[] = [
  /\b100%\s+ats\b/i,
  /\bguaranteed?\s+to\s+pass\b/i,
  /\bats\s+score\b/i,
  /\b(?:your|predicted|estimated)\s+hiring\s+rank(?:ing)?\b/i,
  /\bbeat\s+(?:every|all)\s+ats\b/i,
];

export function formatValidationStatusLabel(status: ValidationStatus): string {
  switch (status) {
    case 'pass':
      return 'Pass';
    case 'warn':
      return 'Warning';
    case 'fail':
      return 'Fail';
    case 'not_assessed':
      return 'Not assessed';
  }
}

export function formatOverallStatusHeading(status: ValidationStatus): string {
  switch (status) {
    case 'pass':
      return 'Technical checks passed';
    case 'warn':
      return 'Technical warnings found';
    case 'fail':
      return 'Technical readability issues found';
    case 'not_assessed':
      return 'Not enough content to assess';
  }
}
