import sample from '../../fixtures/sample-resume.tex?raw';

export default function App() {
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
    </main>
  );
}
