import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { ResumeDocument } from '../../modules/core';
import type { EditorSaveStatus, EditorSectionId } from '../../modules/editor';
import { cn, SplitPane } from '../ui';
import { buildEditorSections, getNextSectionIndex } from './editorSections';
import { buildOrderedSourceOutline } from './sectionOrderModel';
import { SuggestionsPanel } from './SuggestionsPanel';

export interface EditorLayoutProps {
  document: ResumeDocument | null;
  canonicalRevision?: number | null;
  activeSection: EditorSectionId;
  saveStatus?: EditorSaveStatus;
  onSelectSection: (section: EditorSectionId) => void;
  formArea: ReactNode;
  sidebarExtras?: ReactNode;
  preview?: ReactNode;
}

const SAVE_STATUS_LABELS: Record<EditorSaveStatus, string> = {
  idle: 'Ready',
  dirty: 'Unsaved edits',
  saving: 'Saving…',
  saved: 'Saved locally',
  error: 'Save error',
};

export function EditorLayout({
  document,
  canonicalRevision,
  activeSection,
  saveStatus = 'idle',
  onSelectSection,
  formArea,
  sidebarExtras,
  preview,
}: EditorLayoutProps) {
  const sections = buildEditorSections(document);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const formRegionRef = useRef<HTMLDivElement | null>(null);

  const activeItem = sections.find((item) => item.id === activeSection) ?? sections[0];
  const activeLabel = activeItem ? activeItem.label : 'Contact';
  const revision = canonicalRevision ?? document?.revision ?? null;

  function handleNavKeyDown(index: number, event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const target = sections[index];
      if (target) {
        onSelectSection(target.id);
        formRegionRef.current?.focus();
      }
      return;
    }

    const nextIndex = getNextSectionIndex(index, event.key, sections.length);
    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextItem = sections[nextIndex];
    if (!nextItem) {
      return;
    }
    onSelectSection(nextItem.id);
    buttonRefs.current[nextIndex]?.focus();
  }

  const primaryContent = (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
      <nav
        aria-label="Resume sections"
        data-slot="editor-section-nav"
        className="rounded-md border border-border bg-surface p-3"
      >
        <p className="mt-0 mb-2 px-2 text-xs font-semibold tracking-wider text-text-muted uppercase">
          Sections
        </p>
        <ul className="m-0 flex list-none flex-row gap-1 overflow-x-auto p-0 md:flex-col md:overflow-visible">
          {sections.map((section, index) => {
            const isActive = section.id === activeSection;
            const isHidden =
              section.id !== 'contact' && Boolean(document?.hiddenSections.includes(section.id));
            return (
              <li key={section.id} className="shrink-0">
                <button
                  ref={(node) => {
                    buttonRefs.current[index] = node;
                  }}
                  type="button"
                  data-section-id={section.id}
                  data-section-hidden={isHidden ? 'true' : undefined}
                  aria-current={isActive ? 'step' : undefined}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => onSelectSection(section.id)}
                  onKeyDown={(event) => handleNavKeyDown(index, event)}
                  className={cn(
                    'w-full cursor-pointer rounded-sm px-2.5 py-2 text-left text-sm font-medium transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                    isActive
                      ? 'bg-accent text-accent-fg'
                      : 'bg-transparent text-text hover:bg-surface-muted',
                  )}
                >
                  {section.label}
                  {isHidden ? (
                    <span className="ml-1 text-[0.7rem] opacity-75">(Hidden)</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <div
        ref={formRegionRef}
        role="region"
        aria-label={`${activeLabel} editor`}
        data-slot="editor-form-area"
        tabIndex={-1}
        className="flex min-w-0 flex-col gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        {formArea}
        {sidebarExtras}
      </div>
    </div>
  );

  const previewContent = preview ?? (
    <div
      data-slot="editor-preview-placeholder"
      className="rounded-md border border-border bg-surface p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-lg font-semibold text-text">Preview pane</h2>
        <span
          role="status"
          data-save-status={saveStatus}
          className="rounded-sm border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-text-muted"
        >
          {SAVE_STATUS_LABELS[saveStatus]}
        </span>
      </div>
      {document ? (
        <>
          <dl className="m-0 mb-4 grid grid-cols-2 gap-2 rounded-sm border border-border bg-surface-muted p-3 text-xs">
            <div>
              <dt className="text-text-muted">Title</dt>
              <dd className="m-0 font-medium text-text">{document.title}</dd>
            </div>
            <div>
              <dt className="text-text-muted">Canonical revision</dt>
              <dd className="m-0 font-medium text-text">{revision ?? document.revision}</dd>
            </div>
            <div>
              <dt className="text-text-muted">Template</dt>
              <dd className="m-0 font-medium text-text">{document.layout.templateId}</dd>
            </div>
            <div>
              <dt className="text-text-muted">Page size</dt>
              <dd className="m-0 font-medium text-text">{document.layout.pageSize}</dd>
            </div>
          </dl>
          <div
            data-slot="source-outline-preview"
            className="mb-4 rounded-sm border border-border bg-surface-muted p-3 text-xs"
          >
            <p className="mt-0 mb-1.5 font-semibold text-text">Visible source section order</p>
            <ol className="m-0 pl-4 text-text-muted">
              {buildOrderedSourceOutline(document).map((item) => (
                <li key={item.key}>{item.heading}</li>
              ))}
            </ol>
          </div>
          <SuggestionsPanel document={document} />
        </>
      ) : null}
      <p className="m-0 text-sm text-text-muted">
        Local WebAssembly PDF preview, freshness banner, and ATS extraction checks will render in
        this secondary slot.
      </p>
    </div>
  );

  return (
    <SplitPane
      primaryLabel="Structured and LaTeX editor pane"
      secondaryLabel="PDF preview and validation pane"
      primary={primaryContent}
      secondary={previewContent}
    />
  );
}
