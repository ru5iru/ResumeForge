import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const candidateDir = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(candidateDir, 'manifest.json'), 'utf8'));

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function verifyBuffer(buffer, expectedBytes, expectedSha256, label) {
  if (buffer.length !== expectedBytes) {
    throw new Error(`${label}: expected ${expectedBytes} bytes, got ${buffer.length}`);
  }
  const actualSha = sha256(buffer);
  if (actualSha !== expectedSha256) {
    throw new Error(`${label}: SHA-256 mismatch (expected ${expectedSha256}, got ${actualSha})`);
  }
}

async function main() {
  const verifyOnly = process.argv.includes('--verify-only');
  const vendorDir = join(candidateDir, 'vendor');
  mkdirSync(vendorDir, { recursive: true });

  for (const file of manifest.files) {
    const dstPath = resolve(candidateDir, file.path);
    if (!dstPath.startsWith(vendorDir)) {
      throw new Error(`Refusing to access path outside vendor/: ${file.path}`);
    }

    if (existsSync(dstPath)) {
      verifyBuffer(readFileSync(dstPath), file.bytes, file.sha256, file.path);
      continue;
    }

    if (verifyOnly) {
      throw new Error(`Missing local-only asset: ${file.path} (run without --verify-only first)`);
    }

    const response = await fetch(file.url, {
      headers: { 'User-Agent': 'ResumeForge-BusyTeX-Fetcher' },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch ${file.url}: HTTP ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    verifyBuffer(buffer, file.bytes, file.sha256, file.path);
    writeFileSync(dstPath, buffer);
  }

  console.log(
    `${verifyOnly ? 'Verified' : 'Fetched and verified'} ${manifest.files.length} pinned BusyTeX assets (${manifest.texDistribution}).`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
