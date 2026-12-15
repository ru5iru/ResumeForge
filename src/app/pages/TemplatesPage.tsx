import { useState } from 'react';
import { Link } from 'react-router';
import { evaluateTemplateSelection, TemplateGallery } from '../../components/templates';
import type { TemplateId } from '../../modules/core';
import { useEditorStore } from '../../modules/editor';
import { resumeRepository } from '../../modules/storage';
import { APP_ROUTES } from '../routePaths';
import { usePageTitle } from '../usePageTitle';

export function TemplatesPage() {
  usePageTitle('Templates');
  const activeDocument = useEditorStore((state) => state.document);
  const canonicalRevision = useEditorStore((state) => state.canonicalRevision);
  const sessionToken = useEditorStore((state) => state.sessionToken);
  const [previewSelectedId, setPreviewSelectedId] = useState<TemplateId>('classic');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  const selectedTemplateId = activeDocument?.layout.templateId ?? previewSelectedId;

  async function handleSelectTemplate(templateId: TemplateId) {
    setWarningMessage(null);
    setStatusMessage(null);

    if (!activeDocument) {
      setPreviewSelectedId(templateId);
      setStatusMessage(`Previewing ${templateId} template. Open a resume in the editor to apply.`);
      return;
    }

    const evaluation = evaluateTemplateSelection(activeDocument, templateId);
    if (evaluation.kind === 'error') {
      setWarningMessage(evaluation.message);
      return;
    }
    if (evaluation.kind === 'requires_custom_source_confirmation') {
      setWarningMessage(evaluation.reason);
      return;
    }

    setBusy(true);
    const expectedRevision = canonicalRevision ?? activeDocument.revision;
    const result = await resumeRepository.update(activeDocument.id, expectedRevision, {
      layout: evaluation.nextLayout,
    });
    setBusy(false);

    if (result.ok) {
      useEditorStore.getState().applySavedDocument(result.value, sessionToken);
      setStatusMessage(
        `Applied ${templateId} template to "${result.value.title}" without altering resume content.`,
      );
    } else {
      setWarningMessage(result.error.message);
    }
  }

  return (
    <section
      aria-labelledby="templates-heading"
      className="mx-auto w-full max-w-5xl rounded-md border border-border bg-surface p-6 shadow-sm"
    >
      <h1 id="templates-heading" className="mt-0 mb-2 text-2xl font-medium text-text">
        Templates
      </h1>
      <p className="mt-0 mb-6 text-sm text-text-secondary">
        Classic, Modern, Professional, and Academic single-column ATS-oriented LaTeX templates.
        Selecting a template updates layout metadata only and never mutates resume facts or
        overrides custom source silently.
      </p>
      {statusMessage ? (
        <div className="mt-0 mb-3 flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="m-0 text-xs font-medium text-success">
            {statusMessage}
          </p>
          {activeDocument ? (
            <Link
              to={`${APP_ROUTES.editor}/${activeDocument.id}`}
              className="text-xs font-medium text-accent underline-offset-4 hover:underline"
            >
              Return to editor
            </Link>
          ) : null}
        </div>
      ) : null}
      <TemplateGallery
        selectedTemplateId={selectedTemplateId}
        busy={busy}
        warningMessage={warningMessage}
        onSelectTemplate={(id) => void handleSelectTemplate(id)}
      />
    </section>
  );
}
