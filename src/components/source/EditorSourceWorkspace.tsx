import { PanelLoadBoundary } from '../../app/LazyPage';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { computeSha256Hex } from '../../modules/compiler';
import type {
  ResumeDocument,
  Sha256Hex,
  SourceMode,
  SourceOverride,
  TemplateId,
} from '../../modules/core';
import {
  assessResumeCompleteness,
  buildTexDownloadArtifact,
  triggerBrowserFileDownload,
} from '../../modules/export';
import {
  draftRepository,
  sourceOverrideRepository,
  type DraftRepository,
  type SourceOverrideRepository,
  versionRepository,
  type VersionRepository,
} from '../../modules/storage';
import { defaultTemplateRegistry } from '../../modules/templates';
import { createBeforeUnloadGuard } from '../editor/editorAutosaveBridge';
import { Button, Dialog } from '../ui';
import { resolveSourceWorkspaceState } from './customSourceModel';
import { resolveDivergenceAction, type DivergenceResolutionAction } from './divergenceGuardModel';
import { SourceDivergenceGuard } from './SourceDivergenceGuard';

const FALLBACK_HASH = '0'.repeat(64) as Sha256Hex;

// CodeMirror is large, so it loads when the source panel is first shown (RF-213).
const LatexCodeEditor = lazy(() =>
  import('./LatexCodeEditor').then((m) => ({ default: m.LatexCodeEditor })),
);

export interface ActiveSourceSnapshot {
  readonly mode: SourceMode;
  readonly activeSource: string;
  readonly activeSourceHash: Sha256Hex;
  readonly templateId: TemplateId;
  readonly templateVersion: string;
  readonly diverged: boolean;
}

const CUSTOM_SOURCE_VERSION_LABEL = 'Custom LaTeX before regenerating';

type ReplaceAction = 'return' | 'regenerate-custom';

function inBody(node: ReactElement) {
  return typeof window === 'undefined' ? node : createPortal(node, window.document.body);
}

export interface EditorSourceWorkspaceProps {
  readonly document: ResumeDocument;
  readonly overrideRepo?: SourceOverrideRepository;
  readonly draftRepo?: DraftRepository;
  readonly onDownloadTex?: (source: string, title: string) => void;
  readonly onExported?: () => void;
  readonly returnToGeneratedToken?: number;
  /** Called after custom source was saved as a version. */
  readonly onVersionSaved?: () => void;
  readonly versionRepo?: Pick<VersionRepository, 'createSnapshot'>;
  readonly onActiveSourceChange?: (snapshot: ActiveSourceSnapshot) => void;
}

export function EditorSourceWorkspace({
  document,
  overrideRepo = sourceOverrideRepository,
  draftRepo = draftRepository,
  onDownloadTex,
  onExported,
  returnToGeneratedToken = 0,
  onActiveSourceChange,
  onVersionSaved,
  versionRepo = versionRepository,
}: EditorSourceWorkspaceProps) {
  const rendered = useMemo(() => defaultTemplateRegistry.render(document), [document]);

  const generatedSource = rendered.ok ? rendered.value.source : '';
  const templateVersion = rendered.ok ? rendered.value.templateVersion : '1.0.0';
  const renderError = rendered.ok ? null : rendered.error.message;

  const [override, setOverride] = useState<SourceOverride | null>(null);
  const [draftCustomSource, setDraftCustomSource] = useState<string>('');
  const [recoverableDraft, setRecoverableDraft] = useState<string | null>(null);
  const [generatedHash, setGeneratedHash] = useState<Sha256Hex>(FALLBACK_HASH);
  const [hashedActive, setHashedActive] = useState<{
    readonly source: string;
    readonly hash: Sha256Hex;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmEmptyTexOpen, setConfirmEmptyTexOpen] = useState(false);
  const [pendingReplace, setPendingReplace] = useState<ReplaceAction | null>(null);
  const documentRef = useRef(document);
  const pendingDraftRef = useRef<string | null>(null);
  const lastReturnTokenRef = useRef(returnToGeneratedToken);
  const returnToGeneratedRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    documentRef.current = document;
  }, [document]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      overrideRepo.getOverride(document.id),
      draftRepo.getCustomSourceDraft(document.id),
    ]).then(([overrideResult, draftResult]) => {
      if (!active) return;
      if (overrideResult.ok) {
        setOverride(overrideResult.value);
        setDraftCustomSource(overrideResult.value?.source ?? '');
        setErrorMessage(null);
      } else {
        setErrorMessage(overrideResult.error.message);
      }

      if (
        overrideResult.ok &&
        overrideResult.value &&
        draftResult.ok &&
        draftResult.value &&
        draftResult.value.customSource !== overrideResult.value.source
      ) {
        setRecoverableDraft(draftResult.value.customSource);
      } else {
        setRecoverableDraft(null);
      }
    });
    return () => {
      active = false;
    };
  }, [document.id, draftRepo, overrideRepo]);

  useEffect(() => {
    let active = true;
    void computeSha256Hex(new TextEncoder().encode(generatedSource)).then((hex) => {
      if (active) {
        setGeneratedHash(hex as Sha256Hex);
      }
    });
    return () => {
      active = false;
    };
  }, [generatedSource]);

  const workspace = useMemo(
    () => resolveSourceWorkspaceState(document, generatedSource, generatedHash, override),
    [document, generatedSource, generatedHash, override],
  );

  const displayedSource = workspace.mode === 'custom' ? draftCustomSource : workspace.activeSource;
  const hasUnsavedCustomEdits =
    workspace.mode === 'custom' && override !== null && draftCustomSource !== override.source;

  useEffect(() => {
    if (!hasUnsavedCustomEdits) {
      pendingDraftRef.current = null;
      return;
    }

    pendingDraftRef.current = draftCustomSource;
    const resumeId = document.id;
    const timer = setTimeout(() => {
      void draftRepo.saveCustomSourceDraft({
        resumeId,
        payload: documentRef.current,
        baseRevision: documentRef.current.revision,
        customSource: draftCustomSource,
      });
    }, 350);

    const detachUnload = createBeforeUnloadGuard(() => pendingDraftRef.current !== null);

    return () => {
      clearTimeout(timer);
      detachUnload();
    };
  }, [document.id, draftCustomSource, draftRepo, hasUnsavedCustomEdits]);

  useEffect(() => {
    const resumeId = document.id;
    return () => {
      if (pendingDraftRef.current !== null) {
        const sourceToPersist = pendingDraftRef.current;
        void draftRepo.saveCustomSourceDraft({
          resumeId,
          payload: documentRef.current,
          baseRevision: documentRef.current.revision,
          customSource: sourceToPersist,
        });
      }
    };
  }, [document.id, draftRepo]);

  useEffect(() => {
    let active = true;
    void computeSha256Hex(new TextEncoder().encode(displayedSource)).then((hex) => {
      if (active) {
        setHashedActive({ source: displayedSource, hash: hex as Sha256Hex });
      }
    });
    return () => {
      active = false;
    };
  }, [displayedSource]);

  useEffect(() => {
    if (!hashedActive || hashedActive.source !== displayedSource) {
      return;
    }
    onActiveSourceChange?.({
      mode: workspace.mode,
      activeSource: displayedSource,
      activeSourceHash: hashedActive.hash,
      templateId: document.layout.templateId,
      templateVersion,
      diverged: workspace.diverged,
    });
  }, [
    onActiveSourceChange,
    workspace.mode,
    displayedSource,
    hashedActive,
    document.layout.templateId,
    templateVersion,
    workspace.diverged,
  ]);

  async function handleEnterCustomMode() {
    if (busy || !rendered.ok) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const result = await overrideRepo.saveOverride({
      resumeId: document.id,
      source: generatedSource,
      baseRevision: document.revision,
      baseHash: generatedHash,
    });
    setBusy(false);
    if (result.ok) {
      setOverride(result.value);
      setDraftCustomSource(result.value.source);
      setStatusMessage('Switched to custom LaTeX mode. Structured resume data remains intact.');
    } else {
      setErrorMessage(result.error.message);
    }
  }

  async function handleSaveCustomSource() {
    if (busy || !override) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const result = await overrideRepo.saveOverride({
      resumeId: document.id,
      source: draftCustomSource,
      baseRevision: override.baseRevision,
      baseHash: override.baseHash,
    });
    setBusy(false);
    if (result.ok) {
      pendingDraftRef.current = null;
      await draftRepo.clearCustomSourceDraft(document.id);
      setRecoverableDraft(null);
      setOverride(result.value);
      setDraftCustomSource(result.value.source);
      setStatusMessage('Saved custom LaTeX source locally.');
    } else {
      setErrorMessage(result.error.message);
    }
  }

  // Only hand edits count: source still identical to what was generated holds nothing to lose.
  const untouched =
    draftCustomSource === generatedSource ||
    (hashedActive?.source === draftCustomSource && hashedActive.hash === override?.baseHash);
  const hasCustomWork = override !== null && (recoverableDraft !== null || !untouched);

  /** Saves the custom source as a version so replacing it can be undone. */
  async function preserveCustomSource(): Promise<boolean> {
    if (!override || !hasCustomWork) return true;
    const saved = await overrideRepo.saveOverride({
      resumeId: document.id,
      source: recoverableDraft ?? draftCustomSource,
      baseRevision: override.baseRevision,
      baseHash: override.baseHash,
    });
    if (!saved.ok) {
      setErrorMessage(`Your custom source is unchanged: ${saved.error.message}`);
      return false;
    }
    const version = await versionRepo.createSnapshot({
      resumeId: document.id,
      sourceMode: 'custom',
      label: CUSTOM_SOURCE_VERSION_LABEL,
    });
    if (!version.ok) {
      setErrorMessage(`Your custom source is unchanged: ${version.error.message}`);
      return false;
    }
    onVersionSaved?.();
    return true;
  }

  function requestReplace(action: ReplaceAction) {
    if (busy) return;
    if (hasCustomWork) {
      setPendingReplace(action);
      return;
    }
    runReplace(action);
  }

  function runReplace(action: ReplaceAction) {
    setPendingReplace(null);
    if (action === 'return') void handleReturnToGenerated();
    else void handleResolveDivergence(action);
  }

  async function handleReturnToGenerated() {
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    if (!(await preserveCustomSource())) {
      setBusy(false);
      return;
    }
    const result = await overrideRepo.clearOverride(document.id);
    setBusy(false);
    if (result.ok) {
      pendingDraftRef.current = null;
      await draftRepo.clearCustomSourceDraft(document.id);
      setRecoverableDraft(null);
      setOverride(null);
      setDraftCustomSource('');
      setStatusMessage('Returned to generated LaTeX.');
    } else {
      setErrorMessage(result.error.message);
    }
  }

  useEffect(() => {
    returnToGeneratedRef.current = async () => requestReplace('return');
  });

  useEffect(() => {
    if (returnToGeneratedToken > 0 && returnToGeneratedToken !== lastReturnTokenRef.current) {
      lastReturnTokenRef.current = returnToGeneratedToken;
      void returnToGeneratedRef.current();
    }
  }, [returnToGeneratedToken]);

  async function handleResolveDivergence(action: DivergenceResolutionAction) {
    if (busy || !override) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const resolution = resolveDivergenceAction(action, {
      currentRevision: document.revision,
      override: { ...override, source: draftCustomSource || override.source },
      latestGeneratedSource: generatedSource,
      latestGeneratedHash: generatedHash,
    });

    if (action !== 'keep-custom' && !(await preserveCustomSource())) {
      setBusy(false);
      return;
    }

    if (resolution.nextOverride === null) {
      const clearResult = await overrideRepo.clearOverride(document.id);
      setBusy(false);
      if (clearResult.ok) {
        pendingDraftRef.current = null;
        await draftRepo.clearCustomSourceDraft(document.id);
        setRecoverableDraft(null);
        setOverride(null);
        setDraftCustomSource('');
        setStatusMessage('Returned to generated LaTeX mode using latest structured fields.');
      } else {
        setErrorMessage(clearResult.error.message);
      }
      return;
    }

    const saveResult = await overrideRepo.saveOverride({
      resumeId: document.id,
      source: resolution.nextOverride.source,
      baseRevision: resolution.nextOverride.baseRevision,
      baseHash: resolution.nextOverride.baseHash,
    });
    setBusy(false);
    if (saveResult.ok) {
      pendingDraftRef.current = null;
      await draftRepo.clearCustomSourceDraft(document.id);
      setRecoverableDraft(null);
      setOverride(saveResult.value);
      setDraftCustomSource(saveResult.value.source);
      setStatusMessage(
        action === 'regenerate-custom'
          ? 'Regenerated latest template source into custom LaTeX mode.'
          : 'Kept your custom LaTeX source and acknowledged structured changes.',
      );
    } else {
      setErrorMessage(saveResult.error.message);
    }
  }

  async function handleRestoreDraft() {
    if (recoverableDraft === null) return;
    setDraftCustomSource(recoverableDraft);
    setRecoverableDraft(null);
    setStatusMessage('Restored unsaved custom LaTeX edits. Click Save custom LaTeX to persist.');
  }

  async function handleDiscardDraft() {
    pendingDraftRef.current = null;
    await draftRepo.clearCustomSourceDraft(document.id);
    setRecoverableDraft(null);
    setStatusMessage('Discarded unsaved custom LaTeX draft.');
  }

  const completeness = useMemo(
    () =>
      assessResumeCompleteness(document, {
        sourceMode: workspace.mode,
        customSource: displayedSource,
      }),
    [document, workspace.mode, displayedSource],
  );

  function performExportTex() {
    setConfirmEmptyTexOpen(false);
    setErrorMessage(null);
    if (onDownloadTex) {
      onDownloadTex(displayedSource, document.title);
    } else {
      const artifact = buildTexDownloadArtifact(displayedSource, document.title);
      triggerBrowserFileDownload(artifact);
    }
    setStatusMessage('Exported LaTeX source (.tex).');
    onExported?.();
  }

  function handleExportTex() {
    if (completeness.needsWarning) {
      setConfirmEmptyTexOpen(true);
      return;
    }
    performExportTex();
  }

  return (
    <section
      aria-label="LaTeX source workspace"
      data-slot="editor-source-workspace"
      data-source-mode={workspace.mode}
      className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="m-0 text-base font-medium text-text">LaTeX source</h2>
          <span className="rf-folio">
            {workspace.mode === 'custom' ? 'Custom mode' : 'Generated mode'} ·{' '}
            {document.layout.templateId} template
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || Boolean(renderError)}
            onClick={handleExportTex}
          >
            Export .tex
          </Button>

          {workspace.mode === 'generated' ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || Boolean(renderError)}
              onClick={() => void handleEnterCustomMode()}
            >
              Edit custom LaTeX
            </Button>
          ) : (
            <>
              <Button
                variant="primary"
                size="sm"
                disabled={busy || !hasUnsavedCustomEdits}
                onClick={() => void handleSaveCustomSource()}
              >
                Save custom LaTeX
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => requestReplace('return')}
              >
                Return to generated mode
              </Button>
            </>
          )}
        </div>
      </div>

      {renderError ? (
        <p
          role="alert"
          className="m-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {renderError}
        </p>
      ) : null}

      {errorMessage ? (
        <p
          role="alert"
          className="m-0 rounded-sm border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger"
        >
          {errorMessage}
        </p>
      ) : null}

      {statusMessage ? (
        <p role="status" className="m-0 text-xs font-medium text-success">
          {statusMessage}
        </p>
      ) : null}

      {recoverableDraft !== null ? (
        <div
          role="status"
          data-slot="custom-source-draft-recovery"
          className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-warning/40 bg-warning-bg px-4 py-3 text-xs text-text"
        >
          <p className="m-0">
            Unsaved custom LaTeX edits were found from a previous session. Restore them or discard
            the draft.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void handleRestoreDraft()}
            >
              Restore unsaved edits
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleDiscardDraft()}
            >
              Discard
            </Button>
          </div>
        </div>
      ) : null}

      <SourceDivergenceGuard
        diverged={workspace.diverged}
        reason="structured-edit"
        onResolve={(action) => {
          if (action === 'keep-custom') void handleResolveDivergence(action);
          else requestReplace(action === 'return-to-generated' ? 'return' : action);
        }}
      />

      <PanelLoadBoundary label="The LaTeX editor">
        <Suspense
          fallback={
            <p role="status" className="m-0 text-sm text-text-secondary">
              Loading the LaTeX editor…
            </p>
          }
        >
          <LatexCodeEditor
            value={displayedSource}
            readOnly={workspace.mode === 'generated'}
            ariaLabel={
              workspace.mode === 'custom'
                ? 'Custom LaTeX source editor'
                : 'Generated LaTeX source (read-only)'
            }
            onChange={(nextValue) => {
              if (workspace.mode === 'custom') {
                setDraftCustomSource(nextValue);
              }
            }}
          />
        </Suspense>
      </PanelLoadBoundary>

      {inBody(
        // In the body so it still shows when the LaTeX panel is closed or off screen.
        <Dialog
          open={pendingReplace !== null}
          onClose={() => setPendingReplace(null)}
          title="Replace your custom LaTeX?"
          description="Your hand-edited source will be replaced by generated LaTeX."
          footer={
            <>
              <Button variant="secondary" size="sm" onClick={() => setPendingReplace(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  if (pendingReplace) runReplace(pendingReplace);
                }}
              >
                Save a version and replace
              </Button>
            </>
          }
        >
          <p className="m-0 text-sm text-text-secondary">
            A copy is saved in Version history first, as “{CUSTOM_SOURCE_VERSION_LABEL}”.
          </p>
        </Dialog>,
      )}

      <Dialog
        open={confirmEmptyTexOpen}
        onClose={() => setConfirmEmptyTexOpen(false)}
        title="Export an incomplete .tex file?"
        description="Some key information is still missing from this resume."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirmEmptyTexOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={performExportTex}>
              Export anyway
            </Button>
          </>
        }
      >
        <ul className="m-0 list-disc space-y-1 pl-5 text-sm text-text-secondary">
          {completeness.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </Dialog>
    </section>
  );
}
