'use strict';

async function runBusyTexSpike() {
  const statusEl = document.getElementById('status');
  const logEl = document.getElementById('log');
  const report = {
    engine: 'TeXlyre BusyTeX (TeX Live 2026.0 / texlive-basic)',
    crossOriginIsolated: Boolean(window.crossOriginIsolated),
    engineLoaded: false,
    appletVersions: null,
    initMs: null,
    coldCompileMs: null,
    warmCompileMs: null,
    exitCode: null,
    pdfBytes: 0,
    pdfHeaderValid: false,
    log: '',
    error: null,
  };

  let pdfUint8 = null;

  try {
    const texResponse = await fetch('./fixtures/sample-resume.tex');
    if (!texResponse.ok) {
      throw new Error(`Failed to load synthetic fixture: HTTP ${texResponse.status}`);
    }
    const texSource = await texResponse.text();

    const worker = new Worker('./worker.js');
    const prints = [];

    const waitMessage = (predicate) =>
      new Promise((resolve, reject) => {
        worker.onmessage = (ev) => {
          const msg = ev.data || {};
          if (msg.print) prints.push(String(msg.print));
          if (msg.exception) {
            reject(new Error(msg.exception));
            return;
          }
          if (predicate(msg)) resolve(msg);
        };
        worker.onerror = (ev) => reject(new Error(`Worker error: ${ev.message}`));
      });

    const initStart = performance.now();
    const initPromise = waitMessage((m) => Boolean(m.initialized));
    worker.postMessage({ cmd: 'init' });
    const initMsg = await initPromise;
    report.initMs = Math.round(performance.now() - initStart);
    report.engineLoaded = true;
    report.appletVersions = initMsg.initialized;

    statusEl.textContent = `BusyTeX initialized (${report.initMs} ms). Running cold compile…`;

    const compileOnce = async () => {
      const start = performance.now();
      const donePromise = waitMessage((m) => Boolean(m.compiled));
      worker.postMessage({
        cmd: 'compile',
        files: [{ path: 'main.tex', contents: texSource }],
        main_tex_path: 'main.tex',
      });
      const msg = await donePromise;
      return { ms: Math.round(performance.now() - start), result: msg.compiled };
    };

    const cold = await compileOnce();
    report.coldCompileMs = cold.ms;
    report.exitCode = cold.result.exit_code;
    report.log = (cold.result.log || prints.join('\n')).slice(0, 8000);

    if (cold.result.pdf && cold.result.pdf.length > 0) {
      pdfUint8 = new Uint8Array(cold.result.pdf);
      report.pdfBytes = pdfUint8.length;
      const header = new TextDecoder('ascii').decode(pdfUint8.slice(0, 5));
      report.pdfHeaderValid = header === '%PDF-';
    }

    // Run one warm compile to observe warm-run timing
    const warm = await compileOnce();
    report.warmCompileMs = warm.ms;

    worker.terminate();

    statusEl.textContent = JSON.stringify(
      {
        crossOriginIsolated: report.crossOriginIsolated,
        engineLoaded: report.engineLoaded,
        initMs: report.initMs,
        coldCompileMs: report.coldCompileMs,
        warmCompileMs: report.warmCompileMs,
        exitCode: report.exitCode,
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
    if (pdfUint8 && pdfUint8.length > 0) {
      await fetch('./api/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf' },
        body: pdfUint8,
      });
    }
    await fetch('./api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
  } catch {
    // Ignore in standalone preview mode
  }
}

window.addEventListener('error', (ev) => {
  fetch('./api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ error: `window.error: ${ev.message}` }),
  }).catch(() => {});
});

window.addEventListener('DOMContentLoaded', runBusyTexSpike);
