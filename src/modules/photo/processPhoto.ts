import {
  PHOTO_JPEG_QUALITY,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_INPUT_BYTES,
  PHOTO_TARGET_PX,
  bytesToBase64,
  computeSquareCrop,
  resumePhotoSchema,
  type ResumePhoto,
} from '../core';

export const PHOTO_INPUT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type PhotoProcessingErrorCode =
  'unsupported_type' | 'input_too_large' | 'decode_failed' | 'output_too_large' | 'encode_failed';

export class PhotoProcessingError extends Error {
  readonly code: PhotoProcessingErrorCode;
  constructor(code: PhotoProcessingErrorCode, message: string) {
    super(message);
    this.name = 'PhotoProcessingError';
    this.code = code;
  }
}

export interface PhotoCropOptions {
  /** 1 (whole shorter side) to 4. */
  readonly zoom?: number;
  /** -1 to 1, fraction of the free horizontal space. */
  readonly offsetX?: number;
  /** -1 to 1, fraction of the free vertical space. */
  readonly offsetY?: number;
  readonly altText?: string;
}

const QUALITY_STEPS = [PHOTO_JPEG_QUALITY, 0.7, 0.55] as const;

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new PhotoProcessingError('encode_failed', 'The image could not be re-encoded.'));
          return;
        }
        blob
          .arrayBuffer()
          .then((buffer) => resolve(new Uint8Array(buffer)))
          .catch(() =>
            reject(new PhotoProcessingError('encode_failed', 'The image could not be re-encoded.')),
          );
      },
      'image/jpeg',
      quality,
    );
  });
}

/**
 * Turns a chosen image file into the stored headshot: decode, crop to a square, scale to 400 px
 * and re-encode as JPEG. Re-encoding on a canvas drops EXIF and every other metadata block, and
 * the original bytes are never kept (ADR-0011). Everything runs in the browser.
 */
export async function processPhotoFile(
  file: Blob,
  crop: PhotoCropOptions = {},
): Promise<ResumePhoto> {
  if (!(PHOTO_INPUT_TYPES as readonly string[]).includes(file.type)) {
    throw new PhotoProcessingError('unsupported_type', 'Choose a JPEG, PNG or WebP image.');
  }
  if (file.size > PHOTO_MAX_INPUT_BYTES) {
    throw new PhotoProcessingError(
      'input_too_large',
      `Choose an image under ${Math.round(PHOTO_MAX_INPUT_BYTES / (1024 * 1024))} MB.`,
    );
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new PhotoProcessingError('decode_failed', 'That file could not be read as an image.');
  }

  try {
    const square = computeSquareCrop(
      bitmap.width,
      bitmap.height,
      crop.zoom,
      crop.offsetX,
      crop.offsetY,
    );
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_TARGET_PX;
    canvas.height = PHOTO_TARGET_PX;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new PhotoProcessingError('encode_failed', 'The image could not be processed.');
    }
    // JPEG has no transparency: paint white first so transparent PNG areas do not turn black.
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, PHOTO_TARGET_PX, PHOTO_TARGET_PX);
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      bitmap,
      square.x,
      square.y,
      square.size,
      square.size,
      0,
      0,
      PHOTO_TARGET_PX,
      PHOTO_TARGET_PX,
    );

    for (const quality of QUALITY_STEPS) {
      const bytes = await canvasToJpeg(canvas, quality);
      if (bytes.length > PHOTO_MAX_BYTES) {
        continue;
      }
      const altText = crop.altText?.trim();
      const parsed = resumePhotoSchema.safeParse({
        jpegBase64: bytesToBase64(bytes),
        widthPx: PHOTO_TARGET_PX,
        heightPx: PHOTO_TARGET_PX,
        ...(altText ? { altText } : {}),
      });
      if (!parsed.success) {
        throw new PhotoProcessingError(
          'encode_failed',
          parsed.error.issues[0]?.message ?? 'The processed image was not valid.',
        );
      }
      return parsed.data;
    }
    throw new PhotoProcessingError(
      'output_too_large',
      'That image is too detailed to store. Try a simpler or smaller picture.',
    );
  } finally {
    bitmap.close();
  }
}
