import type { ResumeDocument } from '../../modules/core';
import type { ResumeRepository, StorageResult } from '../../modules/storage';

export const SAMPLE_RESUME_TITLE = 'Sample resume (Jordan Taylor)';

/**
 * Creates a clearly named, fully synthetic sample resume in one action so a first-time visitor
 * can see the editor, preview and export working before typing anything of their own.
 */
export async function createSampleResume(
  repository: Pick<ResumeRepository, 'create'>,
): Promise<StorageResult<ResumeDocument>> {
  // The parser and import review code are only needed on this click, so they load on demand.
  const [{ parseResume }, importModule] = await Promise.all([
    import('../../modules/parser'),
    import('../import'),
  ]);
  const {
    acceptAllUnambiguous,
    commitReviewedImport,
    createInitialReviewState,
    SAMPLE_RESUME_TXT_CONTENT,
  } = importModule;
  const reviewed = acceptAllUnambiguous(
    createInitialReviewState(parseResume(SAMPLE_RESUME_TXT_CONTENT)),
  );
  return commitReviewedImport({ ...reviewed, title: SAMPLE_RESUME_TITLE }, repository);
}
