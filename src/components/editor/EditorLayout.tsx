import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { formatLocalTimestamp, type ResumeDocument } from '../../modules/core';
import type { EditorSaveStatus, EditorSectionId } from '../../modules/editor';
import { cn } from '../ui';
import { buildEditorSections, getNextSectionIndex } from './editorSections';
import { buildOrderedSourceOutline } from './sectionOrderModel';
import { SuggestionsPanel } from './SuggestionsPanel';

export interface EditorLayoutProps {
  document: ResumeDocument | null;
  activeSection: EditorSectionId;
  saveStatus?: EditorSaveStatus;
  onSelectSection: (section: EditorSectionId) => void;
  formBanner?: ReactNode;
  formArea: ReactNode;
  sidebarExtras?: ReactNode;
  /** Rendered under the section form in the Content tab (for example version history). */
  contentFooter?: ReactNode;
  preview?: ReactNode;
}

const SAVE_STATUS_LABELS: Record<EditorSaveStatus, string> = {
  idle: 'Ready',
  dirty: 'Unsaved edits',
  saving: 'Saving…',
  saved: 'Saved locally',
  error: 'Save error',
};

const SAVE_STATUS_DOTS: Record<EditorSaveStatus, string> = {
  idle: 'bg-text-muted',
  dirty: 'bg-warning',
  saving: 'bg-info',
  saved: 'bg-success',
  error: 'bg-danger',
};

export type EditorWorkspaceTab = 'content' | 'design' | 'preview';

const WORKSPACE_TABS: ReadonlyArray<{
  readonly id: EditorWorkspaceTab;
  readonly label: string;
  /** The preview is always visible beside the editor on wide screens, so its tab is only for narrow ones. */
  readonly narrowOnly: boolean;
}> = [
  { id: 'content', label: 'Content', narrowOnly: false },
  { id: 'design', label: 'Design', narrowOnly: false },
  { id: 'preview', label: 'Preview', narrowOnly: true },
];

export function EditorLayout({
  document,
  activeSection,
  saveStatus = 'idle',
  onSelectSection,
  formBanner,
  formArea,
  sidebarExtras,
  contentFooter,
  preview,
}: EditorLayoutProps) {
  const sections = buildEditorSections(document);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const formRegionRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [workspaceTab, setWorkspaceTab] = useState<EditorWorkspaceTab>('content');
  const tabIdBase = useId();
  const tabId = (id: EditorWorkspaceTab) => `${tabIdBase}-tab-${id}`;
  const panelId = (id: EditorWorkspaceTab) => `${tabIdBase}-panel-${id}`;

  const activeItem = sections.find((item) => item.id === activeSection) ?? sections[0];
  const activeLabel = activeItem ? activeItem.label : 'Contact';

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
    <div className="grid grid-cols-1 gap-3 md:grid-cols-[10rem_minmax(0,1fr)] min-[1800px]:grid-cols-[12rem_minmax(0,1fr)]">
      <nav
        aria-label="Resume sections"
        data-slot="editor-section-nav"
        className="self-start rounded-md border border-border bg-surface p-2.5 shadow-sm"
      >
        <p className="mt-0 mb-2 px-2 text-xs font-medium text-text-muted">Sections</p>
        <ul className="m-0 flex list-none flex-row flex-wrap gap-1 p-0 md:flex-col">
          {sections.map((section, index) => {
            const isActive = section.id === activeSection;
            const isHidden =
              section.id !== 'contact' && Boolean(document?.hiddenSections.includes(section.id));
            return (
              <li key={section.id} className="max-w-full">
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
                    'rf-interactive flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-sm border px-3 py-2 text-left text-sm font-medium md:min-h-8 md:px-2 md:py-1',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                    isActive
                      ? 'border-border bg-accent-subtle text-accent'
                      : 'border-transparent bg-transparent text-text-secondary hover:bg-hover-surface hover:text-text',
                  )}
                >
                  <span className="min-w-0 break-words">{section.label}</span>
                  {isHidden ? <span className="rf-folio shrink-0">(Hidden)</span> : null}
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
        {formBanner}
        {formArea}
        {contentFooter}
      </div>
    </div>
  );

  const previewContent = preview ?? (
    <div
      data-slot="editor-preview-placeholder"
      className="rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <h2 className="m-0 text-base font-medium text-text">Preview pane</h2>
        <span
          role="status"
          data-save-status={saveStatus}
          className="rf-folio inline-flex items-center gap-2"
        >
          <span
            aria-hidden="true"
            className={cn('h-2 w-2 rounded-xs', SAVE_STATUS_DOTS[saveStatus])}
          />
          {SAVE_STATUS_LABELS[saveStatus]}
        </span>
      </div>
      {document ? (
        <>
          <dl className="m-0 mb-4 grid grid-cols-2 gap-4 rounded-sm border border-border bg-surface-muted/60 p-4 text-xs">
            <div>
              <dt className="text-text-muted">Title</dt>
              <dd className="mt-1 mb-0 font-medium text-text">{document.title}</dd>
            </div>
            <div>
              <dt className="text-text-muted">Last saved</dt>
              <dd className="mt-1 mb-0 font-medium text-text">
                {formatLocalTimestamp(document.updatedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-text-muted">Template</dt>
              <dd className="rf-folio mt-1 mb-0 font-medium text-text">
                {document.layout.templateId}
              </dd>
            </div>
            <div>
              <dt className="text-text-muted">Page size</dt>
              <dd className="rf-folio mt-1 mb-0 font-medium text-text">
                {document.layout.pageSize}
              </dd>
            </div>
          </dl>
          <div
            data-slot="source-outline-preview"
            className="mb-4 rounded-sm border border-border bg-surface-muted/60 p-4 text-xs"
          >
            <p className="mt-0 mb-2 font-medium text-text">Visible source section order</p>
            <ol className="m-0 space-y-1 pl-4 text-text-secondary tabular-nums">
              {buildOrderedSourceOutline(document).map((item) => (
                <li key={item.key}>{item.heading}</li>
              ))}
            </ol>
          </div>
          <SuggestionsPanel document={document} />
        </>
      ) : null}
      <p className="m-0 text-sm text-text-secondary">
        Local PDF preview, freshness banner, and ATS extraction checks render in this secondary
        slot.
      </p>
    </div>
  );

  function handleTabKeyDown(index: number, event: KeyboardEvent<HTMLButtonElement>) {
    const count = WORKSPACE_TABS.length;
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % count;
    else if (event.key === 'ArrowLeft') next = (index - 1 + count) % count;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    if (next === null) return;
    event.preventDefault();
    const target = WORKSPACE_TABS[next];
    if (target) {
      setWorkspaceTab(target.id);
      tabButtonRefs.current[next]?.focus();
    }
  }

  return (
    <div data-slot="editor-workspace" data-workspace-tab={workspaceTab}>
      <div
        role="tablist"
        aria-label="Editor views"
        data-slot="editor-workspace-tabs"
        className="mb-3 flex gap-1 border-b border-border"
      >
        {WORKSPACE_TABS.map((tab, index) => {
          const selected = workspaceTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabButtonRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={tabId(tab.id)}
              aria-selected={selected}
              aria-controls={panelId(tab.id)}
              tabIndex={selected ? 0 : -1}
              data-workspace-tab-button={tab.id}
              onClick={() => setWorkspaceTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(index, event)}
              className={cn(
                'rf-interactive -mb-px min-h-11 cursor-pointer border-b-2 px-4 text-sm font-medium sm:min-h-0 sm:h-9',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                tab.narrowOnly && 'lg:hidden',
                selected
                  ? 'border-accent text-accent'
                  : 'border-transparent text-text-secondary hover:text-text',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] min-[1800px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section
          aria-label="Structured and LaTeX editor pane"
          data-slot="split-primary"
          className={cn('min-w-0 pb-16 lg:pb-0', workspaceTab === 'preview' && 'hidden lg:block')}
        >
          <div
            role="tabpanel"
            id={panelId('content')}
            aria-labelledby={tabId('content')}
            data-slot="editor-tabpanel-content"
            className={cn(workspaceTab === 'design' && 'hidden')}
          >
            {primaryContent}
          </div>
          <div
            role="tabpanel"
            id={panelId('design')}
            aria-labelledby={tabId('design')}
            data-slot="editor-tabpanel-design"
            className={cn('flex flex-col gap-4', workspaceTab !== 'design' && 'hidden')}
          >
            {sidebarExtras ?? (
              <p className="m-0 text-sm text-text-secondary">
                Create or open a resume to change its design.
              </p>
            )}
          </div>
        </section>
        <section
          aria-label="PDF preview and validation pane"
          data-slot="split-secondary"
          id={panelId('preview')}
          role="tabpanel"
          aria-labelledby={tabId('preview')}
          className={cn(
            'min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto',
            workspaceTab !== 'preview' && 'hidden lg:block',
          )}
        >
          {previewContent}
        </section>
      </div>
      {workspaceTab !== 'preview' ? (
        <div
          data-slot="mobile-preview-shortcut-bar"
          className="sticky bottom-0 z-20 -mx-4 mt-4 flex justify-end border-t border-border bg-surface px-4 py-2 sm:-mx-6 sm:px-6 lg:hidden"
        >
          <button
            type="button"
            data-slot="mobile-preview-shortcut"
            onClick={() => {
              setWorkspaceTab('preview');
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="rf-interactive inline-flex min-h-11 cursor-pointer items-center rounded-md border border-transparent bg-accent px-4 text-sm font-medium text-accent-fg shadow-md hover:bg-accent-hover active:bg-accent-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            Preview PDF
          </button>
        </div>
      ) : null}
    </div>
  );
}
