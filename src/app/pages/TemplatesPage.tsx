import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { evaluateTemplateSelection, TemplateGallery } from '../../components/templates';
import type { ResumeDocument, TemplateId } from '../../modules/core';
import { useEditorStore } from '../../modules/editor';
import { resumeRepository, versionRepository } from '../../modules/storage';
import { saveLastOpenedResumeId } from '../lastOpenedResume';
import { APP_ROUTES } from '../routePaths';
import { usePageTitle } from '../usePageTitle';

/**
 * A template is applied to exactly one resume, so with several resumes nothing is pre-selected: a
 * default of the last-opened resume let a template land on the wrong one by accident (RF-320). With
 * a single resume there is nothing to confuse, so it is selected for you.
 */
function pickInitialTargetResumeId(resumes: readonly ResumeDocument[]): string | null {
  return resumes.length === 1 ? (resumes[0]?.id ?? null) : null;
}

export function TemplatesPage() {
  usePageTitle('Templates');
  const activeDocument = useEditorStore((state) => state.document);
  const canonicalRevision = useEditorStore((state) => state.canonicalRevision);
  const sessionToken = useEditorStore((state) => state.sessionToken);
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [previewSelectedId, setPreviewSelectedId] = useState<TemplateId | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [appliedResumeId, setAppliedResumeId] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void resumeRepository.list().then((result) => {
      if (!active) return;
      if (result.ok) {
        setResumes(result.value);
        setSelectedResumeId((current) => {
          if (current && result.value.some((r) => r.id === current)) {
            return current;
          }
          return pickInitialTargetResumeId(result.value);
        });
      }
      setLoadingResumes(false);
    });
    return () => {
      active = false;
    };
  }, [activeDocument?.id]);

  const targetResume =
    resumes.find((resume) => resume.id === selectedResumeId) ??
    (activeDocument && resumes.length === 0 ? activeDocument : null);

  // With several resumes and none chosen yet, applying is disabled and no template shows as selected.
  const needsTarget = !loadingResumes && resumes.length > 1 && !targetResume;
  // With no resume at all nothing is selected until the person picks a template to preview.
  const selectedTemplateId = needsTarget
    ? null
    : targetResume
      ? targetResume.layout.templateId
      : previewSelectedId;

  async function handleSelectTemplate(templateId: TemplateId) {
    setWarningMessage(null);
    setStatusMessage(null);
    setAppliedResumeId(null);

    if (!targetResume) {
      setPreviewSelectedId(templateId);
      setStatusMessage(`Previewing ${templateId} template. Create a resume first to apply it.`);
      return;
    }

    const evaluation = evaluateTemplateSelection(targetResume, templateId);
    if (evaluation.kind === 'error') {
      setWarningMessage(evaluation.message);
      return;
    }
    if (evaluation.kind === 'requires_custom_source_confirmation') {
      setWarningMessage(evaluation.reason);
      return;
    }

    setBusy(true);
    await versionRepository.createSnapshot({
      resumeId: targetResume.id,
      sourceMode: 'generated',
      label: `Before switching to ${templateId} template`,
    });
    const expectedRevision =
      activeDocument?.id === targetResume.id && canonicalRevision !== null
        ? canonicalRevision
        : targetResume.revision;
    const result = await resumeRepository.update(targetResume.id, expectedRevision, {
      layout: evaluation.nextLayout,
    });
    setBusy(false);

    if (result.ok) {
      setResumes((prev) => prev.map((r) => (r.id === result.value.id ? result.value : r)));
      saveLastOpenedResumeId(result.value.id);
      if (activeDocument?.id === result.value.id) {
        useEditorStore.getState().applySavedDocument(result.value, sessionToken);
      }
      setAppliedResumeId(result.value.id);
      const suffix = evaluation.resetNotice ? ` ${evaluation.resetNotice}` : '';
      setStatusMessage(
        `Applied ${templateId} template to "${result.value.title}" without altering resume content.${suffix}`,
      );
    } else {
      setWarningMessage(result.error.message);
    }
  }

  return (
    <section
      aria-labelledby="templates-heading"
      className="mx-auto w-full max-w-none rounded-md border border-border bg-surface p-5 shadow-sm"
    >
      <h1 id="templates-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Templates
      </h1>
      <p className="mt-0 mb-4 text-sm text-text-secondary">
        Most templates are single column and ATS-oriented; those with a photo or side-by-side
        columns say so on their card. Choosing one changes layout only, never your resume content or
        custom source.
      </p>

      <div
        data-slot="templates-target-bar"
        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-surface-muted/60 px-4 py-3"
      >
        {loadingResumes ? (
          <p className="m-0 text-sm text-text-secondary">Loading your saved resumes…</p>
        ) : resumes.length === 0 ? (
          <>
            <p className="m-0 text-sm text-text-secondary">
              No saved resumes yet. Create one to apply a template, or browse the previews.
            </p>
            <Link
              to={APP_ROUTES.create}
              className="rf-interactive inline-flex min-h-11 items-center rounded-sm bg-accent px-4 text-sm font-medium text-accent-fg no-underline shadow-sm hover:bg-accent-hover active:bg-accent-active sm:min-h-0 sm:h-9"
            >
              Create resume
            </Link>
          </>
        ) : (
          <>
            <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3">
              <label htmlFor="templates-target-resume" className="text-sm font-medium text-text">
                Apply template to
              </label>
              <select
                id="templates-target-resume"
                value={targetResume?.id ?? ''}
                disabled={busy}
                onChange={(event) => {
                  setSelectedResumeId(event.target.value || null);
                  setStatusMessage(null);
                  setWarningMessage(null);
                  setAppliedResumeId(null);
                }}
                aria-describedby={targetResume ? undefined : 'templates-target-hint'}
                className="min-h-11 max-w-full min-w-0 rounded-sm border border-border-strong bg-surface px-3 py-1.5 text-base text-text sm:min-h-0 sm:h-9 sm:text-sm"
              >
                {targetResume ? null : <option value="">Choose a resume…</option>}
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.title} ({resume.layout.templateId})
                  </option>
                ))}
              </select>
              {targetResume ? (
                <span data-slot="templates-target-summary" className="sr-only">
                  Target: {targetResume.title}
                </span>
              ) : (
                <span
                  id="templates-target-hint"
                  data-slot="templates-target-hint"
                  className="text-sm text-text-secondary"
                >
                  Choose a resume to apply a template to.
                </span>
              )}
            </div>
            {targetResume ? (
              <Link
                to={`${APP_ROUTES.editor}/${targetResume.id}`}
                className="text-sm font-medium text-accent underline-offset-4 hover:underline"
              >
                Open editor
              </Link>
            ) : null}
          </>
        )}
      </div>

      {statusMessage ? (
        <div className="mt-0 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-success/40 bg-success-bg px-3 py-2">
          <p role="status" className="m-0 text-sm font-medium text-success">
            {statusMessage}
          </p>
          {appliedResumeId ? (
            <Link
              to={`${APP_ROUTES.editor}/${appliedResumeId}`}
              className="text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              Open editor
            </Link>
          ) : null}
        </div>
      ) : null}

      <TemplateGallery
        selectedTemplateId={selectedTemplateId}
        busy={busy}
        applyDisabled={needsTarget}
        warningMessage={warningMessage}
        onSelectTemplate={(id) => void handleSelectTemplate(id)}
      />
    </section>
  );
}
