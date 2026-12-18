/* global self, importScripts, BusytexPipeline, fetch, crypto */
'use strict';

// Hardened ResumeForge BusyTeX compilation worker (RF-198 / RF-199).
// Security invariants:
// - Same-origin assets only (loaded from ./busytex/)
// - Upstream shell-escape handler script is NOT imported
// - shell_escape is hardcoded to false (--no-shell-escape)
// - remote_endpoint is hardcoded to null (zero external package fetching)
// - Every compiler file is SHA-256-checked against ./busytex/manifest.json before anything runs
//   (RF-258). The files are verified first, then loaded from their normal URLs.

self.pipeline = null;

class IntegrityError extends Error {}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyCompilerFiles() {
  const manifestResponse = await fetch('./busytex/manifest.json', { credentials: 'same-origin' });
  if (!manifestResponse.ok) {
    throw new Error(`Compiler manifest could not be loaded (HTTP ${manifestResponse.status}).`);
  }
  const manifest = await manifestResponse.json();
  if (!manifest || !Array.isArray(manifest.assets) || manifest.assets.length === 0) {
    throw new Error('Compiler manifest is invalid.');
  }
  let sawPipeline = false;
  for (const entry of manifest.assets) {
    if (typeof entry.path !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/i.test(entry.path)) {
      throw new Error('Compiler manifest contains an unsafe file name.');
    }
    const response = await fetch(`./busytex/${entry.path}`, { credentials: 'same-origin' });
    if (!response.ok) {
      throw new Error(`Compiler file ${entry.path} could not be loaded (HTTP ${response.status}).`);
    }
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== entry.bytes) {
      throw new IntegrityError(`Compiler file ${entry.path} has the wrong size.`);
    }
    const digest = toHex(await crypto.subtle.digest('SHA-256', bytes));
    if (digest !== entry.sha256) {
      throw new IntegrityError(`Compiler file ${entry.path} does not match its recorded checksum.`);
    }
    if (entry.path === 'busytex_pipeline.js') sawPipeline = true;
  }
  if (!sawPipeline) throw new Error('Compiler manifest does not list busytex_pipeline.js.');
  // The verified files are then loaded from their normal URLs. A blob: URL would execute the exact
  // verified bytes, but the documented CSP (script-src 'self') does not allow blob: scripts, so the
  // browser is trusted to serve the same bytes from its cache on the second request.
  importScripts('./busytex/busytex_pipeline.js');
}

self.onmessage = async ({ data }) => {
  if (!data || typeof data !== 'object') return;

  if (data.cmd === 'init') {
    try {
      self.postMessage({
        progress: { phase: 'downloading', message: 'Loading TeX engine and TeX Live bundle…' },
      });
      await verifyCompilerFiles();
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
      if (err instanceof IntegrityError) {
        self.postMessage({
          exception: `The TeX compiler was not started because a compiler file failed its integrity check. ${err.message} Reload the app to fetch clean files; if it keeps happening, the files on the host may have been changed.`,
        });
        return;
      }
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
