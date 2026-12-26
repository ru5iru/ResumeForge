import { z } from 'zod';

/**
 * Optional resume headshot (ADR-0011). The editor re-encodes every chosen image to a square JPEG
 * in the browser, so stored data never carries the original bytes or their metadata. The schema
 * still validates everything, because documents also arrive through backups and imports.
 */
export const PHOTO_MIN_PX = 200;
export const PHOTO_MAX_PX = 800;
export const PHOTO_TARGET_PX = 400;
export const PHOTO_JPEG_QUALITY = 0.85;
/** Largest decoded JPEG the document may hold. */
export const PHOTO_MAX_BYTES = 150_000;
/** Largest file the editor will try to decode before processing. */
export const PHOTO_MAX_INPUT_BYTES = 10 * 1024 * 1024;
export const PHOTO_MAX_ALT_LENGTH = 120;
export const PHOTO_SHAPES = ['circle', 'square'] as const;

/** Base64 of the JPEG start-of-image marker FF D8 FF. */
const JPEG_BASE64_PREFIX = '/9j/';
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_BASE64_LENGTH = Math.ceil(PHOTO_MAX_BYTES / 3) * 4;
// eslint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u001F\u007F]/;

export function decodedBase64Length(value: string): number {
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  return (value.length / 4) * 3 - padding;
}

export const photoShapeSchema = z.enum(PHOTO_SHAPES);
export type PhotoShape = z.infer<typeof photoShapeSchema>;

export const resumePhotoSchema = z
  .object({
    jpegBase64: z
      .string()
      .min(1, 'Photo data is required')
      .max(MAX_BASE64_LENGTH, 'Photo is too large')
      .refine(
        (value) => value.length % 4 === 0 && BASE64_PATTERN.test(value),
        'Photo data must be base64',
      )
      .refine((value) => value.startsWith(JPEG_BASE64_PREFIX), 'Photo must be a JPEG image')
      .refine((value) => decodedBase64Length(value) <= PHOTO_MAX_BYTES, 'Photo is too large'),
    widthPx: z
      .number()
      .int('Photo width must be a whole number')
      .min(PHOTO_MIN_PX, `Photo must be at least ${PHOTO_MIN_PX} px`)
      .max(PHOTO_MAX_PX, `Photo must be at most ${PHOTO_MAX_PX} px`),
    heightPx: z
      .number()
      .int('Photo height must be a whole number')
      .min(PHOTO_MIN_PX, `Photo must be at least ${PHOTO_MIN_PX} px`)
      .max(PHOTO_MAX_PX, `Photo must be at most ${PHOTO_MAX_PX} px`),
    altText: z
      .string()
      .max(
        PHOTO_MAX_ALT_LENGTH,
        `Photo description must be at most ${PHOTO_MAX_ALT_LENGTH} characters`,
      )
      .refine(
        (value) => !CONTROL_PATTERN.test(value),
        'Photo description cannot contain control characters',
      )
      .optional(),
  })
  .strict()
  .superRefine((photo, ctx) => {
    if (photo.widthPx !== photo.heightPx) {
      ctx.addIssue({
        code: 'custom',
        path: ['heightPx'],
        message: 'Photo must be square',
      });
    }
  });

export type ResumePhoto = z.infer<typeof resumePhotoSchema>;

/** Bytes of the stored JPEG, for the compiler asset (RF-315) and previews. */
export function photoToBytes(photo: ResumePhoto): Uint8Array {
  const binary = atob(photo.jpegBase64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

export interface SquareCrop {
  /** Left edge in source pixels. */
  readonly x: number;
  /** Top edge in source pixels. */
  readonly y: number;
  /** Side length in source pixels. */
  readonly size: number;
}

/**
 * Largest centred square that fits the source, optionally zoomed in (`zoom` 1 to 4) and moved by
 * `offsetX`/`offsetY` in the range -1 to 1 (fraction of the free space). The result always stays
 * inside the source.
 */
export function computeSquareCrop(
  sourceWidth: number,
  sourceHeight: number,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
): SquareCrop {
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  const safeZoom = clamp(Number.isFinite(zoom) ? zoom : 1, 1, 4);
  const base = Math.min(sourceWidth, sourceHeight);
  const size = Math.max(1, Math.floor(base / safeZoom));
  const freeX = sourceWidth - size;
  const freeY = sourceHeight - size;
  const ox = clamp(Number.isFinite(offsetX) ? offsetX : 0, -1, 1);
  const oy = clamp(Number.isFinite(offsetY) ? offsetY : 0, -1, 1);
  return {
    x: Math.round(clamp(freeX / 2 + (ox * freeX) / 2, 0, freeX)),
    y: Math.round(clamp(freeY / 2 + (oy * freeY) / 2, 0, freeY)),
    size,
  };
}

/** Crops smaller than this (in source pixels) are stretched to twice their size or more. */
export const PHOTO_LOW_RESOLUTION_PX = PHOTO_TARGET_PX / 2;

/** True when the chosen crop is small enough that the stored headshot will look soft. */
export function isLowResolutionCrop(cropSizePx: number): boolean {
  return cropSizePx < PHOTO_LOW_RESOLUTION_PX;
}
