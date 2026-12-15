import type { ResumeDocument } from '../../modules/core';
import type { EditorSectionId } from '../../modules/editor';

export type FirstResumeStepId = 'contact' | 'experience' | 'education' | 'preview' | 'export';

export interface FirstResumeStep {
  readonly id: FirstResumeStepId;
  readonly label: string;
  readonly guidance: string;
  readonly completed: boolean;
  readonly targetSection?: EditorSectionId;
}

export interface FirstResumeChecklistProgress {
  readonly steps: readonly FirstResumeStep[];
  readonly completedCount: number;
  readonly totalCount: number;
  readonly isComplete: boolean;
  readonly nextStep: FirstResumeStep | null;
}

export interface BuildFirstResumeChecklistInput {
  readonly document: ResumeDocument;
  readonly hasCompiledPreview: boolean;
  readonly hasExported: boolean;
}

/**
 * Computes real completion state for the first-resume guided checklist (RF-227)
 * directly from the current resume document and session compile/export milestones.
 */
export function buildFirstResumeChecklistProgress(
  input: BuildFirstResumeChecklistInput,
): FirstResumeChecklistProgress {
  const { document, hasCompiledPreview, hasExported } = input;

  const hasContact = document.contact.fullName.trim().length > 0;
  const hasExperience = document.experience.length > 0;
  const hasEducation = document.education.length > 0;

  const steps: FirstResumeStep[] = [
    {
      id: 'contact',
      label: 'Contact',
      guidance: 'Add your name and contact details so employers know how to reach you.',
      completed: hasContact,
      targetSection: 'contact',
    },
    {
      id: 'experience',
      label: 'Experience',
      guidance: 'Add at least one role or work experience entry.',
      completed: hasExperience,
      targetSection: 'experience',
    },
    {
      id: 'education',
      label: 'Education',
      guidance: 'Add your school, degree, or training.',
      completed: hasEducation,
      targetSection: 'education',
    },
    {
      id: 'preview',
      label: 'Preview',
      guidance: 'Click Compile PDF to see how your resume looks on the page.',
      completed: hasCompiledPreview,
    },
    {
      id: 'export',
      label: 'Export',
      guidance: 'Download your compiled PDF or LaTeX (.tex) file to share.',
      completed: hasExported,
    },
  ];

  const completedCount = steps.filter((step) => step.completed).length;
  const nextStep = steps.find((step) => !step.completed) ?? null;

  return {
    steps,
    completedCount,
    totalCount: steps.length,
    isComplete: completedCount === steps.length,
    nextStep,
  };
}
