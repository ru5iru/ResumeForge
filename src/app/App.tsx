import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import sample from '../../fixtures/sample-resume.tex?raw';
import { Button, Dialog, Field, Input } from '../components/ui';

export default function App() {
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
    <main className="mx-auto max-w-[900px] px-4 py-10">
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
    </main>
  );
}
