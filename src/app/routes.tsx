import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, NavLink, Route, Routes, useParams } from 'react-router';
import sample from '../../fixtures/sample-resume.tex?raw';
import { Button, cn, Dialog, Field, Input } from '../components/ui';
import { APP_ROUTES } from './routePaths';

const NAV_ITEMS = [
  { to: APP_ROUTES.dashboard, label: 'Dashboard', end: true },
  { to: APP_ROUTES.create, label: 'Create', end: false },
  { to: APP_ROUTES.editor, label: 'Editor', end: false },
  { to: APP_ROUTES.templates, label: 'Templates', end: false },
  { to: APP_ROUTES.settings, label: 'Settings', end: false },
] as const;

function DashboardPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [resumeTitle, setResumeTitle] = useState('');
  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [savedTitle, setSavedTitle] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = resumeTitle.trim();
    if (!trimmed) {
      setTitleError('Enter a resume title before continuing.');
      titleInputRef.current?.focus();
      return;
    }
    setTitleError(undefined);
    setSavedTitle(trimmed);
    setDialogOpen(false);
  }

  return (
    <>
      <header className="mb-8">
        <p className="text-xs font-semibold tracking-[0.12em] text-text-muted">
          LOCAL-FIRST RESUME BUILDER
        </p>
        <h1 className="my-1 text-[clamp(2rem,5vw,3rem)] font-bold text-text">ResumeForge</h1>
        <p className="text-text-muted">Starter workspace · pre-MVP</p>
      </header>
      <section
        aria-labelledby="status"
        className="my-4 rounded-md border border-border bg-surface p-5"
      >
        <h2 id="status" className="mt-0 mb-2 text-lg font-semibold text-text">
          Implementation status
        </h2>
        <p className="text-text">
          Browser compilation, resume editing, ATS validation and local persistence are not
          implemented yet. Start with the compiler feasibility gate in the roadmap.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => setDialogOpen(true)}>
            New resume dialog
          </Button>
          {savedTitle ? (
            <p role="status" className="m-0 text-sm text-success">
              Draft title ready: {savedTitle}
            </p>
          ) : null}
        </div>
      </section>
      <section
        aria-labelledby="fixture"
        className="my-4 rounded-md border border-border bg-surface p-5"
      >
        <h2 id="fixture" className="mt-0 mb-2 text-lg font-semibold text-text">
          LaTeX proof-of-concept fixture
        </h2>
        <p className="mb-3 text-text-muted">
          Synthetic example for testing compilation and text extraction. No personal data is used.
        </p>
        <pre
          tabIndex={0}
          className="overflow-x-auto whitespace-pre-wrap break-words rounded-sm bg-surface-muted p-4 font-mono text-[0.83rem] text-text"
        >
          {sample}
        </pre>
      </section>
      <Dialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setTitleError(undefined);
        }}
        title="Create draft title"
        description="Verify keyboard navigation, label association, focus restoration, and error states."
        initialFocusRef={titleInputRef}
      >
        <form noValidate onSubmit={handleSave} className="flex flex-col gap-4">
          <Field
            label="Resume title"
            hint="Stored locally in memory for this starter preview."
            required
            {...(titleError ? { error: titleError } : {})}
          >
            {(controlProps) => (
              <Input
                ref={titleInputRef}
                value={resumeTitle}
                onChange={(event) => {
                  setResumeTitle(event.target.value);
                  if (titleError) setTitleError(undefined);
                }}
                placeholder="e.g. Senior Backend Engineer"
                {...controlProps}
              />
            )}
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setDialogOpen(false);
                setTitleError(undefined);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save title
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

function CreatePage() {
  return (
    <section
      aria-labelledby="create-heading"
      className="my-4 rounded-md border border-border bg-surface p-5"
    >
      <h1 id="create-heading" className="mt-0 mb-2 text-2xl font-bold text-text">
        Create resume
      </h1>
      <p className="text-text-muted">
        Paste raw text, import a UTF-8 TXT file, or start from a blank structured resume. Local
        import and deterministic parsing will connect here in Phase 3.
      </p>
    </section>
  );
}

function EditorPage() {
  const { resumeId } = useParams();

  return (
    <section
      aria-labelledby="editor-heading"
      className="my-4 rounded-md border border-border bg-surface p-5"
    >
      <h1 id="editor-heading" className="mt-0 mb-2 text-2xl font-bold text-text">
        Resume editor
      </h1>
      <p className="text-text-muted">
        {resumeId
          ? `Active resume workspace: ${resumeId}`
          : 'Structured form editing, raw LaTeX source override, and live local PDF preview will connect here.'}
      </p>
    </section>
  );
}

function TemplatesPage() {
  return (
    <section
      aria-labelledby="templates-heading"
      className="my-4 rounded-md border border-border bg-surface p-5"
    >
      <h1 id="templates-heading" className="mt-0 mb-2 text-2xl font-bold text-text">
        Templates
      </h1>
      <p className="text-text-muted">
        Classic, Modern, Professional, and Academic single-column ATS-oriented LaTeX templates will
        be selectable here without altering your resume facts.
      </p>
    </section>
  );
}

function SettingsPage() {
  return (
    <section
      aria-labelledby="settings-heading"
      className="my-4 rounded-md border border-border bg-surface p-5"
    >
      <h1 id="settings-heading" className="mt-0 mb-2 text-2xl font-bold text-text">
        Settings
      </h1>
      <p className="text-text-muted">
        Local IndexedDB backup/restore, offline compiler cache status, and clear-data controls will
        be managed here. No data leaves your browser.
      </p>
    </section>
  );
}

function NotFoundPage() {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="my-4 rounded-md border border-danger bg-danger-bg p-5"
    >
      <h1 id="not-found-heading" className="mt-0 mb-2 text-2xl font-bold text-danger">
        Page not found
      </h1>
      <p className="mb-4 text-text">
        The requested route does not exist in ResumeForge. Return to the dashboard to continue
        working locally.
      </p>
      <Link
        to={APP_ROUTES.dashboard}
        className="inline-flex items-center rounded-sm bg-accent px-4 py-2 text-sm font-medium text-accent-fg no-underline hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        Back to Dashboard
      </Link>
    </section>
  );
}

export function AppRoutes() {
  return (
    <div className="mx-auto max-w-[900px] px-4 py-6">
      <nav aria-label="Primary" className="mb-6 flex flex-wrap gap-2 border-b border-border pb-4">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'rounded-sm px-3 py-1.5 text-sm font-medium no-underline transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                isActive
                  ? 'bg-accent text-accent-fg'
                  : 'bg-surface text-text hover:bg-surface-muted',
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <main>
        <Routes>
          <Route path={APP_ROUTES.dashboard} element={<DashboardPage />} />
          <Route path={APP_ROUTES.create} element={<CreatePage />} />
          <Route path={APP_ROUTES.editor} element={<EditorPage />} />
          <Route path={APP_ROUTES.editorWithId} element={<EditorPage />} />
          <Route path={APP_ROUTES.templates} element={<TemplatesPage />} />
          <Route path={APP_ROUTES.settings} element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}
