import { describe, expect, it } from 'vitest';
import { createEmptyResumeDocument, parseResumeDocument } from './resume';
import {
  PHOTO_MAX_BYTES,
  bytesToBase64,
  computeSquareCrop,
  decodedBase64Length,
  isLowResolutionCrop,
  PHOTO_LOW_RESOLUTION_PX,
  photoToBytes,
  resumePhotoSchema,
} from './photo';
import { layoutSettingsSchema } from './layout';

/** Smallest well-formed start of a JPEG (SOI, APP0 marker); enough for the signature check. */
const JPEG_START = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00,
]);

function photo(overrides: Record<string, unknown> = {}) {
  return {
    jpegBase64: bytesToBase64(JPEG_START),
    widthPx: 400,
    heightPx: 400,
    altText: 'Headshot',
    ...overrides,
  };
}

describe('resumePhotoSchema', () => {
  it('accepts a square JPEG within bounds', () => {
    expect(resumePhotoSchema.safeParse(photo()).success).toBe(true);
    expect(resumePhotoSchema.safeParse(photo({ altText: undefined })).success).toBe(true);
  });

  it.each([
    [
      'not a JPEG',
      { jpegBase64: bytesToBase64(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])) },
    ],
    ['not base64', { jpegBase64: '/9j/ not base64!!' }],
    ['empty data', { jpegBase64: '' }],
    ['a data URL', { jpegBase64: 'data:image/jpeg;base64,/9j/4AAQ' }],
    ['too small', { widthPx: 100, heightPx: 100 }],
    ['too large', { widthPx: 900, heightPx: 900 }],
    ['not square', { heightPx: 300 }],
    ['fractional size', { widthPx: 400.5, heightPx: 400.5 }],
    ['alt text too long', { altText: 'a'.repeat(121) }],
    ['alt text with control characters', { altText: 'Head\u0000shot' }],
    ['an unknown key', { path: '../photo.jpg' }],
  ])('rejects %s', (_name, overrides) => {
    expect(resumePhotoSchema.safeParse(photo(overrides)).success).toBe(false);
  });

  it('rejects data above the byte limit', () => {
    const big = new Uint8Array(PHOTO_MAX_BYTES + 3);
    big.set(JPEG_START);
    expect(resumePhotoSchema.safeParse(photo({ jpegBase64: bytesToBase64(big) })).success).toBe(
      false,
    );
    const atLimit = new Uint8Array(PHOTO_MAX_BYTES);
    atLimit.set(JPEG_START);
    expect(resumePhotoSchema.safeParse(photo({ jpegBase64: bytesToBase64(atLimit) })).success).toBe(
      true,
    );
  });

  it('round-trips bytes and reports decoded length', () => {
    const parsed = resumePhotoSchema.parse(photo());
    expect(Array.from(photoToBytes(parsed))).toEqual(Array.from(JPEG_START));
    expect(decodedBase64Length(parsed.jpegBase64)).toBe(JPEG_START.length);
  });
});

describe('photo on the document and layout', () => {
  it('leaves documents without a photo unchanged', () => {
    const doc = createEmptyResumeDocument('t');
    expect('photo' in doc).toBe(false);
    const parsed = parseResumeDocument(doc);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.photo).toBeUndefined();
  });

  it('accepts a photo and a shape, and rejects a bad photo or shape', () => {
    const doc = createEmptyResumeDocument('t');
    const good = parseResumeDocument({
      ...doc,
      photo: photo(),
      layout: { ...doc.layout, photoShape: 'square' },
    });
    expect(good.ok).toBe(true);
    expect(parseResumeDocument({ ...doc, photo: photo({ widthPx: 50, heightPx: 50 }) }).ok).toBe(
      false,
    );
    expect(layoutSettingsSchema.safeParse({ ...doc.layout, photoShape: 'star' }).success).toBe(
      false,
    );
  });
});

describe('computeSquareCrop', () => {
  it('centres the largest square by default', () => {
    expect(computeSquareCrop(1000, 600)).toEqual({ x: 200, y: 0, size: 600 });
    expect(computeSquareCrop(600, 1000)).toEqual({ x: 0, y: 200, size: 600 });
    expect(computeSquareCrop(500, 500)).toEqual({ x: 0, y: 0, size: 500 });
  });

  it('zooms in and moves, always staying inside the source', () => {
    const zoomed = computeSquareCrop(1000, 600, 2);
    expect(zoomed.size).toBe(300);
    for (const [ox, oy] of [
      [-1, -1],
      [1, 1],
      [0, 1],
      [-5, 9],
    ] as const) {
      const crop = computeSquareCrop(1000, 600, 2, ox, oy);
      expect(crop.x).toBeGreaterThanOrEqual(0);
      expect(crop.y).toBeGreaterThanOrEqual(0);
      expect(crop.x + crop.size).toBeLessThanOrEqual(1000);
      expect(crop.y + crop.size).toBeLessThanOrEqual(600);
    }
    expect(computeSquareCrop(1000, 600, 2, -1, -1)).toEqual({ x: 0, y: 0, size: 300 });
    expect(computeSquareCrop(1000, 600, 2, 1, 1)).toEqual({ x: 700, y: 300, size: 300 });
  });

  it('survives bad numbers', () => {
    expect(computeSquareCrop(800, 800, Number.NaN, Number.NaN, Number.POSITIVE_INFINITY).size).toBe(
      800,
    );
    expect(computeSquareCrop(800, 800, 99).size).toBe(200);
    expect(computeSquareCrop(800, 800, 0).size).toBe(800);
  });
});

describe('isLowResolutionCrop (RF-327)', () => {
  it('flags crops below half the stored size and not at or above it', () => {
    expect(PHOTO_LOW_RESOLUTION_PX).toBe(200);
    expect(isLowResolutionCrop(40)).toBe(true);
    expect(isLowResolutionCrop(199)).toBe(true);
    expect(isLowResolutionCrop(200)).toBe(false);
    expect(isLowResolutionCrop(1200)).toBe(false);
  });
});
