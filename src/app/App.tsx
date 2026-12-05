import sample from '../../fixtures/sample-resume.tex?raw';

export default function App() {
  return (
    <main>
      <header>
        <p className="eyebrow">LOCAL-FIRST RESUME BUILDER</p>
        <h1>ResumeForge</h1>
        <p>Starter workspace · pre-MVP</p>
      </header>
      <section aria-labelledby="status">
        <h2 id="status">Implementation status</h2>
        <p>
          Browser compilation, resume editing, ATS validation and local persistence are not
          implemented yet. Start with the compiler feasibility gate in the roadmap.
        </p>
      </section>
      <section aria-labelledby="fixture">
        <h2 id="fixture">LaTeX proof-of-concept fixture</h2>
        <p>
          Synthetic example for testing compilation and text extraction. No personal data is used.
        </p>
        <pre tabIndex={0}>{sample}</pre>
      </section>
    </main>
  );
}
