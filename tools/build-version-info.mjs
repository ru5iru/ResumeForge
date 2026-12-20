import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function resolveBuildVersionInfo() {
  let version = '0.0.0';
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    if (typeof pkg.version === 'string' && pkg.version.trim().length > 0) {
      version = pkg.version.trim();
    }
  } catch {
    // Fallback to 0.0.0 if unreadable
  }
  let commit = 'dev';
  try {
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (sha.length > 0) commit = sha;
  } catch {
    // Fallback when building outside a git checkout
  }
  return { version, commit };
}
