import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const PACKAGE_JSON_PATH = path.join(REPO_ROOT, 'package.json');
const LOCKFILE_PATH = path.join(REPO_ROOT, 'package-lock.json');
const NOTICES_PATH = path.join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md');

test('THIRD_PARTY_NOTICES.md documents every direct runtime dependency and lockfile pins sha512 integrity', () => {
  assert.equal(fs.existsSync(NOTICES_PATH), true, 'THIRD_PARTY_NOTICES.md must exist');
  const notices = fs.readFileSync(NOTICES_PATH, 'utf8');
  const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'));
  const lock = JSON.parse(fs.readFileSync(LOCKFILE_PATH, 'utf8'));

  const directDeps = Object.keys(pkg.dependencies ?? {});
  assert.ok(directDeps.length > 0, 'Expected direct runtime dependencies');

  for (const dep of directDeps) {
    assert.ok(
      notices.includes(`\`${dep}\``),
      `THIRD_PARTY_NOTICES.md must document direct dependency "${dep}"`,
    );
    const lockEntry = lock.packages?.[`node_modules/${dep}`];
    assert.ok(lockEntry, `package-lock.json must contain entry for node_modules/${dep}`);
    assert.match(
      lockEntry.integrity ?? '',
      /^sha512-/,
      `Lockfile entry for ${dep} must pin sha512 integrity`,
    );
  }
});

test('RF-197: AGPL-3.0-or-later LICENSE, NOTICE, Corresponding Source offer, and deployed public notices exist', () => {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'));
  assert.equal(pkg.license, 'AGPL-3.0-or-later');

  const requiredFiles = [
    'LICENSE',
    'NOTICE',
    'THIRD_PARTY_NOTICES.md',
    'public/LICENSE.txt',
    'public/NOTICE.txt',
    'public/THIRD_PARTY_NOTICES.txt',
  ];
  for (const rel of requiredFiles) {
    const full = path.join(REPO_ROOT, rel);
    assert.equal(fs.existsSync(full), true, `${rel} must exist`);
  }

  const licenseText = fs.readFileSync(path.join(REPO_ROOT, 'LICENSE'), 'utf8');
  assert.match(licenseText, /GNU AFFERO GENERAL PUBLIC LICENSE/i);
  assert.match(licenseText, /Version 3, 19 November 2007/i);

  const noticeText = fs.readFileSync(path.join(REPO_ROOT, 'NOTICE'), 'utf8');
  assert.match(noticeText, /AGPL-3\.0-or-later/i);
  assert.match(noticeText, /Corresponding Source/i);
  assert.match(noticeText, /https:\/\/github\.com\/ru5iru\/ResumeForge/i);
});
