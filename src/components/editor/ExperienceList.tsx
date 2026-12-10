import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ExperienceEntry } from '../../modules/core';
import { Button, Dialog } from '../ui';
import {
  formatExperienceCardTitle,
  formatExperienceDateSummary,
  MAX_EXPERIENCE_ENTRIES,
} from './experienceListModel';

export interface ExperienceListProps {
  entries: readonly ExperienceEntry[];
  saving: boolean;
  statusMessage?: string | null;
  errorMessage?: string | null;
  initialPendingDeleteId?: string | null;
  onAddRole: () => void | Promise<void>;
  onRemoveRole: (id: string) => void | Promise<void>;
  onReorderRole?: (fromIndex: number, toIndex: number) => void | Promise<void>;
  renderCardBody?: (entry: ExperienceEntry, index: number) => ReactNode;
}

export function ExperienceList({
  entries,
  saving,
  statusMessage,
  errorMessage,
  initialPendingDeleteId = null,
  onAddRole,
  onRemoveRole,
  onReorderRole,
  renderCardBody,
}: ExperienceListProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(initialPendingDeleteId);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  const pendingDeleteIndex =
    pendingDeleteId !== null ? entries.findIndex((entry) => entry.id === pendingDeleteId) : -1;
  const pendingDeleteEntry = pendingDeleteIndex >= 0 ? entries[pendingDeleteIndex] : null;
  const pendingDeleteTitle = pendingDeleteEntry
    ? formatExperienceCardTitle(pendingDeleteEntry, pendingDeleteIndex)
    : '';

  async function handleConfirmDelete() {
    if (!pendingDeleteEntry || saving) {
      return;
    }
    const targetId = pendingDeleteEntry.id;
    setPendingDeleteId(null);
    await onRemoveRole(targetId);
  }

  return (
    <section
      aria-labelledby="experience-list-heading"
      className="rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="experience-list-heading" className="mt-0 mb-1 text-base font-medium text-text">
            Experience
          </h2>
          <p className="m-0 text-sm text-text-secondary">
            Add or remove roles. Each role keeps a stable canonical ID; removing a role requires
            confirmation.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          disabled={saving || entries.length >= MAX_EXPERIENCE_ENTRIES}
          onClick={() => void onAddRole()}
        >
          Add role
        </Button>
      </div>

      {errorMessage ? (
        <p
          role="alert"
          className="mt-0 mb-4 rounded-sm border border-danger bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {errorMessage}
        </p>
      ) : null}

      {statusMessage ? (
        <p role="status" className="mt-0 mb-4 text-xs font-medium text-success">
          {statusMessage}
        </p>
      ) : null}

      {entries.length === 0 ? (
        <div
          data-slot="experience-empty-state"
          className="rounded-sm border border-dashed border-border bg-surface-muted p-6 text-center"
        >
          <p className="mt-0 mb-2 text-sm font-medium text-text">No experience roles added yet.</p>
          <p className="m-0 text-xs text-text-muted">
            Select &ldquo;Add role&rdquo; to create your first experience card.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {entries.map((entry, index) => {
            const cardTitle = formatExperienceCardTitle(entry, index);
            const dateSummary = formatExperienceDateSummary(entry);

            return (
              <article
                key={entry.id}
                data-slot="experience-card"
                data-entry-id={entry.id}
                className="rounded-md border border-border bg-surface-muted p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="m-0 text-base font-semibold text-text">{cardTitle}</h3>
                    {dateSummary ? (
                      <p className="mt-0.5 mb-0 text-xs text-text-muted">{dateSummary}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onReorderRole ? (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={saving || index === 0}
                          aria-label={`Move ${cardTitle} up`}
                          onClick={() => void onReorderRole(index, index - 1)}
                        >
                          Move up
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={saving || index === entries.length - 1}
                          aria-label={`Move ${cardTitle} down`}
                          onClick={() => void onReorderRole(index, index + 1)}
                        >
                          Move down
                        </Button>
                      </>
                    ) : null}
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      aria-label={`Remove ${cardTitle}`}
                      onClick={() => setPendingDeleteId(entry.id)}
                    >
                      Remove role
                    </Button>
                  </div>
                </div>

                {renderCardBody ? <div className="mt-4">{renderCardBody(entry, index)}</div> : null}
              </article>
            );
          })}
        </div>
      )}

      <Dialog
        open={pendingDeleteEntry !== null}
        onClose={() => setPendingDeleteId(null)}
        title="Remove experience role?"
        {...(pendingDeleteEntry
          ? {
              description: `This will remove "${pendingDeleteTitle}" and all of its bullets from this resume.`,
            }
          : {})}
        initialFocusRef={cancelButtonRef}
      >
        <div className="flex justify-end gap-2">
          <Button
            ref={cancelButtonRef}
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => setPendingDeleteId(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={saving}
            onClick={() => void handleConfirmDelete()}
          >
            Confirm remove
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
