import { useEffect, useId, useRef, useState } from 'react';
import { PHOTO_MAX_ALT_LENGTH, computeSquareCrop, isLowResolutionCrop } from '../../modules/core';
import type { PhotoShape, ResumePhoto } from '../../modules/core';
import {
  PHOTO_INPUT_TYPES,
  PhotoProcessingError,
  processPhotoFile,
  type PhotoProcessingErrorCode,
} from '../../modules/photo';
import { Button, Input } from '../ui';

const PREVIEW_PX = 192;

const ERROR_MESSAGES: Record<PhotoProcessingErrorCode, string> = {
  unsupported_type: 'Choose a JPEG, PNG or WebP image.',
  input_too_large: 'That file is larger than 10 MB. Choose a smaller image.',
  decode_failed: 'That file could not be read as an image. Try a different photo.',
  output_too_large: 'The photo is too detailed to store. Try a simpler or smaller image.',
  encode_failed: 'The photo could not be prepared in this browser. Try a different image.',
};

export interface PhotoPanelProps {
  photo: ResumePhoto | undefined;
  shape: PhotoShape;
  saving: boolean;
  onSavePhoto: (photo: ResumePhoto | undefined) => void | Promise<void>;
  onShapeChange: (shape: PhotoShape) => void | Promise<void>;
}

interface Pending {
  readonly file: File;
  readonly bitmap: ImageBitmap;
}

export function PhotoPanel({ photo, shape, saving, onSavePhoto, onShapeChange }: PhotoPanelProps) {
  const uid = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [altText, setAltText] = useState(photo?.altText ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => pending?.bitmap.close();
  }, [pending]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!pending || !canvas || !context) return;
    const crop = computeSquareCrop(
      pending.bitmap.width,
      pending.bitmap.height,
      zoom,
      offsetX,
      offsetY,
    );
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, PREVIEW_PX, PREVIEW_PX);
    context.drawImage(
      pending.bitmap,
      crop.x,
      crop.y,
      crop.size,
      crop.size,
      0,
      0,
      PREVIEW_PX,
      PREVIEW_PX,
    );
  }, [pending, zoom, offsetX, offsetY]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!(PHOTO_INPUT_TYPES as readonly string[]).includes(file.type)) {
      setError(ERROR_MESSAGES.unsupported_type);
      return;
    }
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      setPending({ file, bitmap });
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
    } catch {
      setError(ERROR_MESSAGES.decode_failed);
    }
  }

  async function handleUse() {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const trimmedAlt = altText.trim();
      const next = await processPhotoFile(pending.file, {
        zoom,
        offsetX,
        offsetY,
        ...(trimmedAlt ? { altText: trimmedAlt } : {}),
      });
      await onSavePhoto(next);
      setPending(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (caught) {
      setError(
        caught instanceof PhotoProcessingError
          ? ERROR_MESSAGES[caught.code]
          : 'The photo could not be saved. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  function handleCancel() {
    setPending(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleAltSave() {
    if (!photo) return;
    const trimmed = altText.trim();
    const { altText: _previous, ...rest } = photo;
    void _previous;
    await onSavePhoto(trimmed ? { ...rest, altText: trimmed } : rest);
  }

  const cropSizePx = pending
    ? computeSquareCrop(pending.bitmap.width, pending.bitmap.height, zoom, offsetX, offsetY).size
    : 0;
  const lowResolution = pending !== null && isLowResolutionCrop(cropSizePx);

  const circle = shape === 'circle';
  const previewClass = circle ? 'rounded-full' : 'rounded-md';

  return (
    <section
      aria-labelledby={`${uid}-heading`}
      data-slot="photo-panel"
      className="mb-4 rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h2 id={`${uid}-heading`} className="mt-0 mb-1 text-base font-medium text-text">
        Headshot (optional)
      </h2>
      <p className="mt-0 mb-3 text-sm text-text-secondary">
        Off by default. The photo is cropped and resized in your browser, stored only in this resume
        on this device, and used by photo templates.
      </p>
      <p
        data-slot="photo-ats-note"
        className="mt-0 mb-4 rounded-sm border border-border bg-accent-subtle p-3 text-xs text-text"
      >
        Many applicant tracking systems ignore photos, and some employers and countries (for example
        the US, UK and Canada) prefer applications without one. Only add a photo when the job or
        region expects it. Only photo templates (Photo header, Photo sidebar, Europass-style) show
        it.
      </p>

      <input
        ref={fileInputRef}
        id={`${uid}-file`}
        type="file"
        accept={PHOTO_INPUT_TYPES.join(',')}
        className="sr-only"
        aria-label="Choose headshot file"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />

      {pending ? (
        <div className="flex flex-col gap-4" data-slot="photo-crop">
          <div className="flex flex-wrap items-start gap-4">
            <canvas
              ref={canvasRef}
              width={PREVIEW_PX}
              height={PREVIEW_PX}
              role="img"
              aria-label="Crop preview of your headshot"
              className={`h-32 w-32 border border-border ${previewClass}`}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <label className="flex flex-col gap-1 text-sm text-text">
                Zoom
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.05}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-text">
                Move left or right
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={offsetX}
                  onChange={(event) => setOffsetX(Number(event.target.value))}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-text">
                Move up or down
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={offsetY}
                  onChange={(event) => setOffsetY(Number(event.target.value))}
                />
              </label>
            </div>
          </div>
          {lowResolution ? (
            <p
              role="status"
              data-slot="photo-low-resolution"
              className="m-0 rounded-sm border border-warning/40 bg-warning-bg px-3 py-2 text-xs text-text"
            >
              This crop is only {cropSizePx} × {cropSizePx} px, so it will look soft when printed. A
              larger photo or less zoom gives a sharper result. You can still use it.
            </p>
          ) : null}
          <label className="flex flex-col gap-1 text-sm font-medium text-text">
            Description for screen readers (optional)
            <Input
              value={altText}
              maxLength={PHOTO_MAX_ALT_LENGTH}
              onChange={(event) => setAltText(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              loading={busy}
              disabled={busy || saving}
              onClick={() => void handleUse()}
            >
              Use this photo
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={handleCancel}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {photo ? (
            <div className="flex flex-wrap items-center gap-4">
              <img
                src={`data:image/jpeg;base64,${photo.jpegBase64}`}
                alt={photo.altText ?? 'Your headshot'}
                width={96}
                height={96}
                data-slot="photo-preview"
                className={`h-24 w-24 border border-border object-cover ${previewClass}`}
              />
              <fieldset className="m-0 border-0 p-0">
                <legend className="mb-1 text-sm font-medium text-text">Shape</legend>
                <div className="flex gap-4 text-sm text-text">
                  {(['circle', 'square'] as const).map((option) => (
                    <label key={option} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`${uid}-shape`}
                        value={option}
                        checked={shape === option}
                        disabled={saving}
                        onChange={() => void onShapeChange(option)}
                      />
                      {option === 'circle' ? 'Circle' : 'Square'}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          ) : null}
          {photo ? (
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-text">
                Description for screen readers
                <Input
                  value={altText}
                  maxLength={PHOTO_MAX_ALT_LENGTH}
                  onChange={(event) => setAltText(event.target.value)}
                />
              </label>
              <Button
                type="button"
                variant="secondary"
                disabled={saving || altText.trim() === (photo.altText ?? '')}
                onClick={() => void handleAltSave()}
              >
                Save description
              </Button>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
            >
              {photo ? 'Replace photo' : 'Choose photo'}
            </Button>
            {photo ? (
              <Button
                type="button"
                variant="danger"
                disabled={saving}
                onClick={() => void onSavePhoto(undefined)}
              >
                Remove photo
              </Button>
            ) : null}
          </div>
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 mb-0 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
