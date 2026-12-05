'use strict';

// Hardened Gate 0 worker: imports only busytex_pipeline.js, omits shell-escape script loading,
// and hardcodes remote_endpoint=null and shell_escape=false.
importScripts('busytex_pipeline.js');

self.pipeline = null;

self.onmessage = async ({ data }) => {
  if (!data || typeof data !== 'object') return;

  if (data.cmd === 'init') {
    try {
      self.pipeline = new BusytexPipeline(
        'busytex.js',
        'busytex.wasm',
        [],
        ['texlive-basic.js'],
        [],
        (msg) => postMessage({ print: msg }),
        (appletVersions) => postMessage({ initialized: appletVersions }),
        true,
        BusytexPipeline.ScriptLoaderWorker,
        null,
        null,
        null,
      );
    } catch (err) {
      postMessage({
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
      postMessage({ compiled: result });
    } catch (err) {
      postMessage({
        exception: `Exception during compilation: ${err instanceof Error ? err.stack || err.message : String(err)}`,
      });
    }
  }
};
