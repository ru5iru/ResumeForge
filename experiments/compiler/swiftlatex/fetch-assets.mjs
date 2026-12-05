import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const candidateDir = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(candidateDir, 'manifest.json'), 'utf8'));

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function verifyFile(targetPath, expectedBytes, expectedSha256, label) {
  const buf = readFileSync(targetPath);
  if (buf.length !== expectedBytes) {
    throw new Error(`${label}: expected ${expectedBytes} bytes, got ${buf.length}`);
  }
  const actualSha = sha256(buf);
  if (actualSha !== expectedSha256) {
    throw new Error(`${label}: SHA-256 mismatch (expected ${expectedSha256}, got ${actualSha})`);
  }
}

function extractArchive(zipPath, destDir) {
  if (process.platform === 'win32') {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Force -LiteralPath '${zipPath.replaceAll("'", "''")}' -DestinationPath '${destDir.replaceAll("'", "''")}'`,
      ],
      { stdio: 'inherit' },
    );
  } else {
    execFileSync('unzip', ['-o', '-q', zipPath, '-d', destDir], { stdio: 'inherit' });
  }
}

async function main() {
  const verifyOnly = process.argv.includes('--verify-only');
  const vendorDir = join(candidateDir, 'vendor');

  if (verifyOnly) {
    for (const file of manifest.files) {
      const targetPath = resolve(candidateDir, file.path);
      if (!existsSync(targetPath)) {
        throw new Error(`Missing local-only asset: ${file.path} (run without --verify-only first)`);
      }
      verifyFile(targetPath, file.bytes, file.sha256, file.path);
    }
    console.log(
      `Verified ${manifest.files.length} pinned SwiftLaTeX ${manifest.version} local assets.`,
    );
    return;
  }

  const workDir = mkdtempSync(join(tmpdir(), 'resumeforge-swiftlatex-'));
  try {
    const zipPath = join(workDir, manifest.archive.filename);
    const extractDir = join(workDir, 'extracted');

    const response = await fetch(manifest.archive.url, {
      headers: { 'User-Agent': 'ResumeForge-SwiftLaTeX-Fetcher' },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${manifest.archive.url}: HTTP ${response.status}`);
    }
    writeFileSync(zipPath, Buffer.from(await response.arrayBuffer()));
    verifyFile(zipPath, manifest.archive.bytes, manifest.archive.sha256, manifest.archive.filename);

    mkdirSync(extractDir, { recursive: true });
    extractArchive(zipPath, extractDir);

    mkdirSync(vendorDir, { recursive: true });
    for (const file of manifest.files) {
      const srcPath = resolve(extractDir, file.archivePath);
      const dstPath = resolve(candidateDir, file.path);
      if (!dstPath.startsWith(vendorDir)) {
        throw new Error(`Refusing to write outside vendor/: ${file.path}`);
      }
      verifyFile(srcPath, file.bytes, file.sha256, file.archivePath);
      copyFileSync(srcPath, dstPath);
    }

    console.log(
      `Fetched and verified ${manifest.files.length} SwiftLaTeX ${manifest.version} assets into vendor/.`,
    );
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
