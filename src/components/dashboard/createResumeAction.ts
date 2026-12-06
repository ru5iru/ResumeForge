import type { PageSize, ResumeDocument } from '../../modules/core';
import { resumeRepository, type ResumeRepository, type StorageResult } from '../../modules/storage';

export interface CreateBlankResumeParams {
  readonly title?: string;
  readonly pageSize?: PageSize;
}

export interface SingleFlightResumeCreator {
  submit(params?: CreateBlankResumeParams): Promise<StorageResult<ResumeDocument>>;
  isInFlight(): boolean;
}

/**
 * Ensures a blank resume creation action executes at most once concurrently,
 * preventing duplicate blank records from rapid double-clicks or repeated submits.
 */
export function createSingleFlightResumeCreator(
  repository: Pick<ResumeRepository, 'create'> = resumeRepository,
): SingleFlightResumeCreator {
  let activePromise: Promise<StorageResult<ResumeDocument>> | null = null;

  return {
    submit(params: CreateBlankResumeParams = {}): Promise<StorageResult<ResumeDocument>> {
      if (activePromise) {
        return activePromise;
      }

      const trimmedTitle = params.title?.trim() ?? '';
      const createInput = {
        ...(trimmedTitle.length > 0 ? { title: trimmedTitle } : {}),
        ...(params.pageSize ? { layout: { pageSize: params.pageSize } } : {}),
      };

      const promise = repository.create(createInput).finally(() => {
        activePromise = null;
      });
      activePromise = promise;
      return promise;
    },

    isInFlight(): boolean {
      return activePromise !== null;
    },
  };
}
