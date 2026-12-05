'use strict';

async function runSwiftLatexSpike() {
  const statusEl = document.getElementById('status');
  const logEl = document.getElementById('log');
  const report = {
    engine: 'SwiftLaTeX PdfTeXEngine v20022022',
    texliveEndpoint: `${window.location.origin}/texlive/`,
    engineLoaded: false,
    initMs: null,
    compileMs: null,
    compileStatus: null,
    pdfBytes: 0,
    pdfHeaderValid: false,
    log: '',
    error: null,
  };

  try {
    const texResponse = await fetch('./fixtures/sample-resume.tex');
    if (!texResponse.ok) {
      throw new Error(`Failed to load synthetic fixture: HTTP ${texResponse.status}`);
    }
    const texSource = await texResponse.text();

    const engine = new PdfTeXEngine();
    const initStart = performance.now();
    await engine.loadEngine();
    report.initMs = Math.round(performance.now() - initStart);
    report.engineLoaded = engine.isReady();

    // Enforce same-origin local endpoint; never use upstream https://texlive2.swiftlatex.com/.
    // Upstream PdfTeXEngine.js v20022022 line 237 has a bug that clears `this.latexWorker = undefined`
    // inside setTexliveEndpoint(); restore the live worker reference without mutating vendor files.
    const liveWorker = engine.latexWorker;
    engine.setTexliveEndpoint(report.texliveEndpoint);
    engine.latexWorker = liveWorker;
    engine.writeMemFSFile('main.tex', texSource);
    engine.setEngineMainFile('main.tex');

    statusEl.textContent = `Engine ready (${report.initMs} ms). Compiling fixtures/sample-resume.tex…`;
    const compileStart = performance.now();
    const result = await engine.compileLaTeX();
    report.compileMs = Math.round(performance.now() - compileStart);
    report.compileStatus = result.status;
    report.log = result.log || '';

    if (result.pdf && result.pdf.length > 0) {
      report.pdfBytes = result.pdf.length;
      const header = new TextDecoder('ascii').decode(result.pdf.slice(0, 5));
      report.pdfHeaderValid = header === '%PDF-';
    }

    statusEl.textContent = JSON.stringify(
      {
        engineLoaded: report.engineLoaded,
        initMs: report.initMs,
        compileMs: report.compileMs,
        compileStatus: report.compileStatus,
        pdfBytes: report.pdfBytes,
        pdfHeaderValid: report.pdfHeaderValid,
      },
      null,
      2,
    );
    logEl.textContent = report.log;
  } catch (err) {
    report.error = err instanceof Error ? err.message : String(err);
    statusEl.textContent = `ERROR: ${report.error}`;
  }

  try {
    await fetch('./api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
  } catch {
    // Ignore report failure in standalone preview mode
  }
}

window.addEventListener('error', (ev) => {
  fetch('./api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ error: `window.error: ${ev.message}` }),
  }).catch(() => {});
});

window.addEventListener('DOMContentLoaded', runSwiftLatexSpike);
