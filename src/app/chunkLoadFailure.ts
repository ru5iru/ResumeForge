const CHUNK_FAILURE =
  /dynamically imported module|importing a module script failed|ChunkLoadError|Loading chunk|Failed to fetch/i;

/** True only when the browser could not download a code-split file, not for bugs while rendering. */
export function isChunkLoadFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return CHUNK_FAILURE.test(`${error.name} ${error.message}`);
}
