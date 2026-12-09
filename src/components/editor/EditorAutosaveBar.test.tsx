import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyResumeDocument } from '../../modules/core';
import { EditorAutosaveBar } from './EditorAutosaveBar';
import { buildLatestDraftDownload, createBeforeUnloadGuard } from './editorAutosaveBridge';

describe('EditorAutosaveBar & editorAutosaveBridge (RF-082)', () => {
  it('blocks navigation unload when dirty and allows unload when clean', () => {
    const listeners = new Map<string, EventListenerOrEventListenerObject>();
    const mockTarget = {
      addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
        listeners.set(type, listener);
      },
      removeEventListener(type: string) {
        listeners.delete(type);
      },
    };

    let dirty = true;
    const detach = createBeforeUnloadGuard(() => dirty, mockTarget);
    const handler = listeners.get('beforeunload');
    expect(handler).toBeTypeOf('function');

    const dirtyEvent = { preventDefault: vi.fn(), returnValue: 'initial' };
    (handler as EventListener)(dirtyEvent as unknown as Event);
    expect(dirtyEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(dirtyEvent.returnValue).toBe('');

    dirty = false;
    const cleanEvent = { preventDefault: vi.fn(), returnValue: 'initial' };
    (handler as EventListener)(cleanEvent as unknown as Event);
    expect(cleanEvent.preventDefault).not.toHaveBeenCalled();

    detach();
    expect(listeners.size).toBe(0);
  });

  it('builds a valid JSON export of the latest in-memory draft', () => {
    const doc = {
      ...createEmptyResumeDocument('Unsaved Emergency Draft'),
      summary: 'Latest unsaved summary line.',
    };
    const artifact = buildLatestDraftDownload(doc);
    expect(artifact).not.toBeNull();
    if (!artifact) return;
    expect(artifact.filename).toContain('.json');
    expect(artifact.byteLength).toBeGreaterThan(0);
    const parsed = JSON.parse(artifact.json) as { document: { title: string; summary: string } };
    expect(parsed.document.title).toBe('Unsaved Emergency Draft');
    expect(parsed.document.summary).toBe('Latest unsaved summary line.');
  });

  it('renders save status, retry button, latest draft export, quota warning, and conflict dialog', () => {
    const doc = createEmptyResumeDocument('Quota Test Resume');

    const quotaHtml = renderToStaticMarkup(
      <EditorAutosaveBar
        document={doc}
        saveStatus="error"
        saveError={{ kind: 'quota', message: 'Storage quota exceeded' }}
        lastSavedAt="2026-04-01T10:00:00.000Z"
        onRetrySave={() => {}}
        onExportDraft={() => {}}
        onReloadLatest={() => {}}
        onSaveAsDuplicate={() => {}}
        onDismissConflict={() => {}}
      />,
    );
    expect(quotaHtml).toContain('data-slot="editor-autosave-bar"');
    expect(quotaHtml).toContain('Save failed');
    expect(quotaHtml).toContain('Local browser storage is full');
    expect(quotaHtml).toContain('Export latest draft (JSON)');
    expect(quotaHtml).toContain('Retry save');

    const conflictHtml = renderToStaticMarkup(
      <EditorAutosaveBar
        document={doc}
        saveStatus="error"
        saveError={{ kind: 'conflict', message: 'Revision conflict', currentRevision: 5 }}
        lastSavedAt="2026-04-01T10:00:00.000Z"
        onRetrySave={() => {}}
        onExportDraft={() => {}}
        onReloadLatest={() => {}}
        onSaveAsDuplicate={() => {}}
        onDismissConflict={() => {}}
      />,
    );
    expect(conflictHtml).toContain('Resume changed in another tab');
    expect(conflictHtml).toContain('Save my edits as a copy');
    expect(conflictHtml).toContain('Reload latest version');
  });
});
