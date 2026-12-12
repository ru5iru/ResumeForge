/* global self, importScripts, BusytexPipeline */
'use strict';

// Hardened ResumeForge BusyTeX compilation worker (RF-198 / RF-199).
// Security invariants:
// - Same-origin assets only (loaded from ./busytex/)
// - Upstream shell-escape handler script is NOT imported
// - shell_escape is hardcoded to false (--no-shell-escape)
// - remote_endpoint is hardcoded to null (zero external package fetching)
importScripts('./busytex/busytex_pipeline.js');

self.pipeline = null;

self.onmessage = async ({ data }) => {
  if (!data || typeof data !== 'object') return;

  if (data.cmd === 'init') {
    try {
      self.postMessage({
        progress: { phase: 'downloading', message: 'Loading TeX engine and TeX Live bundle…' },
      });
      self.pipeline = new BusytexPipeline(
        './busytex/busytex.js',
        './busytex/busytex.wasm',
        [],
        ['./busytex/texlive-basic.js'],
        [],
        (msg) => self.postMessage({ print: msg }),
        (appletVersions) => self.postMessage({ initialized: appletVersions }),
        true,
        BusytexPipeline.ScriptLoaderWorker,
        null,
        null,
        null,
      );
    } catch (err) {
      self.postMessage({
        exception: `Exception during initialization: ${err instanceof Error ? err.stack || err.message : String(err)}`,
      });
    }
    return;
  }

  if (data.cmd === 'compile' && self.pipeline) {
    try {
      const result = await self.pipeline.compile(
        data.files,
        data.main_tex_path,
        false, // bibtex disabled
        false, // biber disabled
        false, // makeindex disabled
        'never', // rerun
        'silent', // verbose
        'pdftex_bibtex8', // driver
        [], // no extra remote data packages
        null, // remote_endpoint disabled
        false, // shell_escape strictly disabled
      );
      self.postMessage({ compiled: result });
    } catch (err) {
      self.postMessage({
        exception: `Exception during compilation: ${err instanceof Error ? err.stack || err.message : String(err)}`,
      });
    }
  }
};
