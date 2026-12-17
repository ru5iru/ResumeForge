import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ResumeDocument, VersionSnapshot } from '../../modules/core';
import { versionRepository } from '../../modules/storage';
import { Button, Dialog, Field, Input } from '../ui';
import { describeVersionChanges } from './versionDiff';
import {
  restoreVersionSnapshot,
  saveVersionSnapshot,
  validateVersionLabel,
} from './versionHistoryActions';

export interface VersionHistoryPanelProps {
  readonly document: ResumeDocument;
  readonly sourceMode: 'generated' | 'custom';
  /** Saves pending edits; resolves false when they could not be saved (the action is then aborted). */
  readonly onBeforeAction: () => Promise<boolean>;
  readonly onRestored: (restored: ResumeDocument) => void;
  readonly loadSnapshots?: (resumeId: string) => Promise<VersionSnapshot[] | string>;
}

type ListState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly snapshots: VersionSnapshot[] };

async function defaultLoadSnapshots(resumeId: string): Promise<VersionSnapshot[] | string> {
  const result = await versionRepository.listSnapshots(resumeId);
  return result.ok ? result.value : result.error.message;
}

function formatLocal(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  return Number.isNaN(date.getTime()) ? isoTimestamp : date.toLocaleString();
}

export function VersionHistoryPanel({
  document,
  sourceMode,
  onBeforeAction,
  onRestored,
  loadSnapshots = defaultLoadSnapshots,
}: VersionHistoryPanelProps) {
  const resumeId = document.id;
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState<'save' | 'restore' | null>(null);
  const [notice, setNotice] = useState<{ kind: 'status' | 'error'; text: string } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<VersionSnapshot | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(async () => {
    const loaded = await loadSnapshots(resumeId);
    setList(
      typeof loaded === 'string'
        ? { kind: 'error', message: loaded }
        : { kind: 'ready', snapshots: loaded },
    );
  }, [loadSnapshots, resumeId]);

  useEffect(() => {
    let active = true;
    void loadSnapshots(resumeId).then((loaded) => {
      if (!active) return;
      setList(
        typeof loaded === 'string'
          ? { kind: 'error', message: loaded }
          : { kind: 'ready', snapshots: loaded },
      );
    });
    return () => {
      active = false;
    };
  }, [loadSnapshots, resumeId]);

  const labelValidation = validateVersionLabel(label);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !labelValidation.ok) return;
    setBusy('save');
    setNotice(null);
    if (!(await onBeforeAction())) {
      setBusy(null);
      setNotice({
        kind: 'error',
        text: 'Your latest edits could not be saved, so no version was created.',
      });
      return;
    }
    const outcome = await saveVersionSnapshot(resumeId, label, sourceMode);
    setBusy(null);
    if (outcome.ok) {
      setLabel('');
      setNotice({ kind: 'status', text: 'Version saved on this device.' });
      await refresh();
    } else {
      setNotice({ kind: 'error', text: outcome.message });
    }
  }

  async function handleRestore(target: VersionSnapshot) {
    if (busy) return;
    setBusy('restore');
    setNotice(null);
    if (!(await onBeforeAction())) {
      setBusy(null);
      setRestoreTarget(null);
      setNotice({
        kind: 'error',
        text: 'Your latest edits could not be saved, so nothing was restored.',
      });
      return;
    }
    const outcome = await restoreVersionSnapshot(resumeId, target.id, sourceMode);
    setBusy(null);
    setRestoreTarget(null);
    if (outcome.ok) {
      onRestored(outcome.value);
      setExpandedId(null);
      setNotice({
        kind: 'status',
        text: `Restored the version from ${formatLocal(target.createdAt)}. Your previous content was saved as a version first.`,
      });
    } else {
      setNotice({ kind: 'error', text: outcome.message });
    }
    await refresh();
  }

  return (
    <section
      aria-labelledby="version-history-heading"
      data-slot="version-history"
      className="rounded-md border border-border bg-surface p-4 shadow-sm"
    >
      <h2 id="version-history-heading" className="mt-0 mb-1 text-base font-medium text-text">
        Version history
      </h2>
      <p className="mt-0 mb-3 text-xs text-text-muted">
        Snapshots stay on this device. Restoring never deletes your current content: it is saved as
        a version first.
      </p>

      <form
        noValidate
        onSubmit={(event) => void handleSave(event)}
        className="mb-3 flex flex-col gap-2"
      >
        <Field
          label="Version name (optional)"
          {...(label !== '' && !labelValidation.ok ? { error: labelValidation.message } : {})}
        >
          {(controlProps) => (
            <Input
              {...controlProps}
              value={label}
              placeholder="For example: Before applying to Acme"
              autoComplete="off"
              onChange={(event) => setLabel(event.target.value)}
            />
          )}
        </Field>
        <div>
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            loading={busy === 'save'}
            disabled={busy !== null || !labelValidation.ok}
          >
            Save version
          </Button>
        </div>
      </form>

      {notice ? (
        <p
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={
            notice.kind === 'error'
              ? 'mt-0 mb-3 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger'
              : 'mt-0 mb-3 rounded-sm border border-border bg-surface-muted px-3 py-2 text-xs text-success'
          }
        >
          {notice.text}
        </p>
      ) : null}

      {list.kind === 'loading' ? (
        <p role="status" className="m-0 text-sm text-text-muted">
          Loading versions…
        </p>
      ) : list.kind === 'error' ? (
        <div role="alert" className="text-sm text-danger">
          <p className="mt-0 mb-2">Could not load versions: {list.message}</p>
          <Button size="sm" variant="secondary" onClick={() => void refresh()}>
            Retry loading versions
          </Button>
        </div>
      ) : list.snapshots.length === 0 ? (
        <p className="m-0 text-sm text-text-secondary">
          No saved versions yet. Save one before making big changes.
        </p>
      ) : (
        <ul aria-label="Saved versions" className="m-0 flex list-none flex-col gap-2 p-0">
          {list.snapshots.map((snapshot) => {
            const expanded = expandedId === snapshot.id;
            const changes = expanded ? describeVersionChanges(document, snapshot.document) : [];
            const title = snapshot.label ?? 'Untitled version';
            return (
              <li
                key={snapshot.id}
                className="rounded-sm border border-border bg-surface-muted/50 p-3"
              >
                <p className="m-0 text-sm font-medium text-text">{title}</p>
                <p className="rf-folio mt-1 mb-2">
                  <time dateTime={snapshot.createdAt}>{formatLocal(snapshot.createdAt)}</time>
                  {snapshot.customSource ? ' · includes custom LaTeX' : null}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-expanded={expanded}
                    aria-label={`${expanded ? 'Hide comparison' : 'Compare'}: ${title}, ${formatLocal(snapshot.createdAt)}`}
                    onClick={() => setExpandedId(expanded ? null : snapshot.id)}
                  >
                    {expanded ? 'Hide comparison' : 'Compare'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy !== null}
                    aria-label={`Restore: ${title}, ${formatLocal(snapshot.createdAt)}`}
                    onClick={() => setRestoreTarget(snapshot)}
                  >
                    Restore
                  </Button>
                </div>
                {expanded ? (
                  <div className="mt-3 text-xs text-text-secondary" data-slot="version-comparison">
                    {changes.length === 0 ? (
                      <p className="m-0">This version matches your current resume.</p>
                    ) : (
                      <>
                        <p className="mt-0 mb-1 font-medium text-text">
                          Restoring this version would change:
                        </p>
                        <ul className="m-0 list-disc pl-4">
                          {changes.map((change) => (
                            <li key={change.area}>
                              <strong className="font-medium text-text">{change.area}:</strong>{' '}
                              {change.detail}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={restoreTarget !== null}
        onClose={busy === 'restore' ? () => undefined : () => setRestoreTarget(null)}
        title="Restore this version?"
        description={
          restoreTarget
            ? `Replace the current resume with "${restoreTarget.label ?? 'Untitled version'}" from ${formatLocal(restoreTarget.createdAt)}.`
            : 'Replace the current resume with a saved version.'
        }
        initialFocusRef={cancelRef}
        footer={
          <>
            <Button
              ref={cancelRef}
              variant="secondary"
              disabled={busy === 'restore'}
              onClick={() => setRestoreTarget(null)}
            >
              Cancel
            </Button>
            <Button
              loading={busy === 'restore'}
              disabled={restoreTarget === null || busy === 'restore'}
              onClick={() => {
                if (restoreTarget) void handleRestore(restoreTarget);
              }}
            >
              Restore version
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm text-text-secondary">
          Your current content is saved as a new version first, so you can switch back at any time.
        </p>
      </Dialog>
    </section>
  );
}
