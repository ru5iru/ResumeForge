import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_MANIFEST_PATH = join(
  REPO_ROOT,
  'experiments',
  'compiler',
  'busytex',
  'manifest.json',
);
export const DEFAULT_VENDOR_DIR = join(REPO_ROOT, 'experiments', 'compiler', 'busytex', 'vendor');
export const DEFAULT_STAGE_DIR = join(REPO_ROOT, 'public', 'compiler', 'busytex');

// ADR-0002 recorded budget: 121.78 MiB raw (76.60 MiB gzip); every individual file < 100 MB (GitHub Pages limit).
export const MAX_SINGLE_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_TOTAL_RAW_BYTES = 135 * 1024 * 1024;

export function computeSha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function verifyAssetBuffer(buffer, expectedBytes, expectedSha256, label) {
  if (buffer.length !== expectedBytes) {
    throw new Error(`${label}: expected ${expectedBytes} bytes, got ${buffer.length}`);
  }
  if (buffer.length >= MAX_SINGLE_FILE_BYTES) {
    throw new Error(`${label}: file size ${buffer.length} exceeds 100 MiB static-hosting limit`);
  }
  const actualSha = computeSha256(buffer);
  if (actualSha !== expectedSha256) {
    throw new Error(`${label}: SHA-256 mismatch (expected ${expectedSha256}, got ${actualSha})`);
  }
}

export async function stageBusytexAssets(options = {}) {
  const manifestPath = options.manifestPath ?? DEFAULT_MANIFEST_PATH;
  const vendorDir = options.vendorDir ?? DEFAULT_VENDOR_DIR;
  const stageDir = options.stageDir ?? DEFAULT_STAGE_DIR;
  const verifyOnly = Boolean(options.verifyOnly);
  const fetchFn = options.fetchFn ?? fetch;

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error('BusyTeX manifest contains no files.');
  }

  mkdirSync(vendorDir, { recursive: true });
  mkdirSync(stageDir, { recursive: true });

  let totalBytes = 0;
  const stagedFiles = [];

  for (const file of manifest.files) {
    const filename = basename(file.path);
    const vendorPath = resolve(vendorDir, filename);
    if (!vendorPath.startsWith(resolve(vendorDir))) {
      throw new Error(`Refusing to write outside vendor dir: ${file.path}`);
    }

    let buffer;
    if (existsSync(vendorPath)) {
      buffer = readFileSync(vendorPath);
      verifyAssetBuffer(buffer, file.bytes, file.sha256, file.path);
    } else {
      if (verifyOnly) {
        throw new Error(`Missing cached BusyTeX asset: ${file.path}`);
      }
      const response = await fetchFn(file.url, {
        headers: { 'User-Agent': 'ResumeForge-BusyTeX-Stager' },
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch ${file.url}: HTTP ${response.status}`);
      }
      buffer = Buffer.from(await response.arrayBuffer());
      verifyAssetBuffer(buffer, file.bytes, file.sha256, file.path);
      writeFileSync(vendorPath, buffer);
    }

    totalBytes += buffer.length;
    if (totalBytes > MAX_TOTAL_RAW_BYTES) {
      throw new Error(
        `Total staged BusyTeX asset size (${totalBytes} bytes) exceeds budget (${MAX_TOTAL_RAW_BYTES} bytes).`,
      );
    }

    // Omit upstream busytex_worker.js from public staging; ResumeForge uses hardened public/compiler/worker.js.
    if (filename === 'busytex_worker.js') {
      continue;
    }

    const stagePath = resolve(stageDir, filename);
    copyFileSync(vendorPath, stagePath);
    stagedFiles.push({
      path: filename,
      bytes: file.bytes,
      sha256: file.sha256,
    });
  }

  const runtimeManifest = {
    schemaVersion: 1,
    engine: 'busytex',
    version: manifest.version,
    texDistribution: manifest.texDistribution,
    assets: stagedFiles,
  };
  writeFileSync(join(stageDir, 'manifest.json'), `${JSON.stringify(runtimeManifest, null, 2)}\n`);

  return {
    version: manifest.version,
    stagedCount: stagedFiles.length,
    totalBytes,
    stageDir,
  };
}

const isDirectExecution =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const verifyOnly = process.argv.includes('--verify-only');
  stageBusytexAssets({ verifyOnly })
    .then((result) => {
      const mib = (result.totalBytes / (1024 * 1024)).toFixed(2);
      console.log(
        `Staged and SHA-256-verified ${result.stagedCount} BusyTeX assets (${mib} MiB raw) into ${result.stageDir}.`,
      );
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    });
}
