import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const FORBIDDEN_ARCHIVE_PATTERNS = [
  /^\.tmp\//i,
  /(^|\/)\.env(\.|$)/i,
  /\.(pem|key|p12|pfx)$/i,
  /^node_modules\//i,
  /^dist\//i,
  /(^|\/)id_rsa(\.pub)?$/i,
];

export function findForbiddenArchivePaths(paths) {
  return paths.filter((entry) => FORBIDDEN_ARCHIVE_PATTERNS.some((pattern) => pattern.test(entry)));
}

export function verifyReleaseArchive({ cwd = process.cwd(), ref = 'HEAD' } = {}) {
  const pkg = JSON.parse(readFileSync(resolve(cwd, 'package.json'), 'utf8'));
  const changelog = readFileSync(resolve(cwd, 'CHANGELOG.md'), 'utf8');
  const expectedHeading = `## [${pkg.version}]`;
  if (!changelog.includes(expectedHeading)) {
    throw new Error(`CHANGELOG.md is missing version heading "${expectedHeading}"`);
  }

  const fileListRaw = execFileSync('git', ['ls-tree', '-r', '--name-only', ref], {
    cwd,
    encoding: 'utf8',
  });
  const archivedPaths = fileListRaw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const forbidden = findForbiddenArchivePaths(archivedPaths);
  if (forbidden.length > 0) {
    throw new Error(`Forbidden paths present in release tree (${ref}): ${forbidden.join(', ')}`);
  }

  const archiveBuffer = execFileSync(
    'git',
    ['archive', '--format=tar', `--prefix=resumeforge-${pkg.version}/`, ref],
    { cwd, maxBuffer: 64 * 1024 * 1024 },
  );
  const sha256 = createHash('sha256').update(archiveBuffer).digest('hex');

  return {
    version: pkg.version,
    ref,
    fileCount: archivedPaths.length,
    archiveBytes: archiveBuffer.byteLength,
    sha256,
  };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const summary = verifyReleaseArchive();
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}
