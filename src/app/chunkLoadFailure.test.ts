import { describe, expect, it } from 'vitest';
import { isChunkLoadFailure } from './chunkLoadFailure';

describe('isChunkLoadFailure', () => {
  it('recognises failed downloads of code-split files', () => {
    expect(
      isChunkLoadFailure(new TypeError('Failed to fetch dynamically imported module: x.js')),
    ).toBe(true);
    expect(isChunkLoadFailure(new TypeError('error loading dynamically imported module'))).toBe(
      true,
    );
    expect(isChunkLoadFailure(new TypeError('Importing a module script failed.'))).toBe(true);
  });

  it('does not hide ordinary render errors', () => {
    expect(isChunkLoadFailure(new Error('Simulated render failure'))).toBe(false);
    expect(isChunkLoadFailure('boom')).toBe(false);
  });
});
