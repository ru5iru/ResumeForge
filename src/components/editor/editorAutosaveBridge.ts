import type { ResumeDocument } from '../../modules/core';
import {
  buildEmergencyResumeExport,
  type EmergencyExportArtifact,
  type NavigationEventTarget,
} from '../../modules/storage';

export interface BeforeUnloadEventLike {
  preventDefault(): void;
  returnValue: string;
}

export function createBeforeUnloadGuard(
  hasUnsavedChanges: () => boolean,
  target?: NavigationEventTarget,
): () => void {
  const eventTarget =
    target ?? (typeof window !== 'undefined' ? (window as NavigationEventTarget) : undefined);
  if (!eventTarget) {
    return () => {};
  }

  const listener: EventListener = (event) => {
    if (!hasUnsavedChanges()) {
      return;
    }
    const unloadEvent = event as unknown as BeforeUnloadEventLike;
    unloadEvent.preventDefault();
    unloadEvent.returnValue = '';
  };

  eventTarget.addEventListener('beforeunload', listener);
  return () => {
    eventTarget.removeEventListener('beforeunload', listener);
  };
}

export function buildLatestDraftDownload(document: ResumeDocument): EmergencyExportArtifact | null {
  const result = buildEmergencyResumeExport(document);
  return result.ok ? result.value : null;
}

export function triggerJsonDraftDownload(document: ResumeDocument): EmergencyExportArtifact | null {
  const artifact = buildLatestDraftDownload(document);
  if (!artifact) {
    return null;
  }
  if (typeof window === 'undefined' || typeof globalThis.document === 'undefined') {
    return artifact;
  }
  const blob = new Blob([artifact.json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = globalThis.document.createElement('a');
  link.href = url;
  link.download = artifact.filename;
  globalThis.document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return artifact;
}
