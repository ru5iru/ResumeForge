import type { ResumeDocument } from '../../modules/core';
import { parseResume } from '../../modules/parser';
import type { ResumeRepository, StorageResult } from '../../modules/storage';
import {
  acceptAllUnambiguous,
  commitReviewedImport,
  createInitialReviewState,
  SAMPLE_RESUME_TXT_CONTENT,
} from '../import';

export const SAMPLE_RESUME_TITLE = 'Sample resume (Jordan Taylor)';

/**
 * Creates a clearly named, fully synthetic sample resume in one action so a first-time visitor
 * can see the editor, preview and export working before typing anything of their own.
 */
export async function createSampleResume(
  repository: Pick<ResumeRepository, 'create'>,
): Promise<StorageResult<ResumeDocument>> {
  const reviewed = acceptAllUnambiguous(
    createInitialReviewState(parseResume(SAMPLE_RESUME_TXT_CONTENT)),
  );
  return commitReviewedImport({ ...reviewed, title: SAMPLE_RESUME_TITLE }, repository);
}
