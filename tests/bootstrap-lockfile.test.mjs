import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function validateLockfile(pkg, lock) {
  assert.equal(lock.lockfileVersion, 3, 'lockfileVersion must be 3');
  assert.equal(lock.name, pkg.name, 'lockfile name must match package.json');
  assert.equal(lock.version, pkg.version, 'lockfile version must match package.json');

  const rootEntry = lock.packages?.[''];
  assert(rootEntry, 'lockfile must contain root package entry');
  assert.deepEqual(
    rootEntry.dependencies,
    pkg.dependencies,
    'lockfile dependencies must match package.json',
  );
  assert.deepEqual(
    rootEntry.devDependencies,
    pkg.devDependencies,
    'lockfile devDependencies must match package.json',
  );

  const entries = Object.entries(lock.packages).filter(([key]) => key !== '');
  assert(entries.length > 0, 'lockfile must contain resolved packages');

  for (const [pkgPath, meta] of entries) {
    assert(
      typeof meta.version === 'string' && meta.version.length > 0,
      `${pkgPath}: missing version`,
    );

    if (meta.inBundle === true) {
      const parentIdx = pkgPath.lastIndexOf('/node_modules/');
      assert(parentIdx > 0, `${pkgPath}: inBundle package must be nested under a parent package`);
      const parentPath = pkgPath.slice(0, parentIdx);
      const parentMeta = lock.packages[parentPath];
      assert(
        parentMeta &&
          typeof parentMeta.resolved === 'string' &&
          parentMeta.resolved.startsWith('https://registry.npmjs.org/') &&
          typeof parentMeta.integrity === 'string' &&
          /^sha512-[A-Za-z0-9+/=]+$/.test(parentMeta.integrity),
        `${pkgPath}: inBundle parent ${parentPath} must have verified registry resolved URL and sha512 integrity`,
      );
      continue;
    }

    assert(
      typeof meta.resolved === 'string' && meta.resolved.startsWith('https://registry.npmjs.org/'),
      `${pkgPath}: resolved URL must use https://registry.npmjs.org/`,
    );
    assert(
      typeof meta.integrity === 'string' && /^sha512-[A-Za-z0-9+/=]+$/.test(meta.integrity),
      `${pkgPath}: missing or invalid sha512 integrity hash`,
    );
  }
}

function validateCiWorkflow(workflowText) {
  assert.match(workflowText, /\bnpm ci\b/, 'CI workflow must run npm ci');
  assert.doesNotMatch(workflowText, /\bnpm install\b/, 'CI workflow must not run npm install');
}

test('package-lock.json matches package.json and pins registry URLs with sha512 integrity', () => {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.doesNotThrow(() => validateLockfile(pkg, lock));
});

test('lockfile validator rejects missing integrity, non-registry URLs, and manifest drift', () => {
  const pkg = JSON.parse(read('package.json'));
  const validLock = JSON.parse(read('package-lock.json'));

  const missingIntegrity = structuredClone(validLock);
  const firstKey = Object.keys(missingIntegrity.packages).find((k) => k !== '');
  delete missingIntegrity.packages[firstKey].integrity;
  assert.throws(() => validateLockfile(pkg, missingIntegrity), /integrity/);

  const untrustedUrl = structuredClone(validLock);
  untrustedUrl.packages[firstKey].resolved = 'http://example.invalid/evil.tgz';
  assert.throws(() => validateLockfile(pkg, untrustedUrl), /registry\.npmjs\.org/);

  const driftedManifest = structuredClone(validLock);
  driftedManifest.packages[''].dependencies.react = '^18.0.0';
  assert.throws(() => validateLockfile(pkg, driftedManifest), /dependencies/);

  const orphanBundled = structuredClone(validLock);
  orphanBundled.packages['node_modules/fake-orphan-bundle'] = {
    version: '1.0.0',
    inBundle: true,
  };
  assert.throws(() => validateLockfile(pkg, orphanBundled), /inBundle/);
});

test('CI workflow uses npm ci instead of npm install', () => {
  const workflow = read('.github/workflows/ci.yml');
  assert.doesNotThrow(() => validateCiWorkflow(workflow));
});

test('CI workflow validator rejects transitional npm install usage', () => {
  assert.throws(() => validateCiWorkflow('steps:\n  - run: npm install --no-audit\n'), /npm ci/);
  assert.throws(
    () => validateCiWorkflow('steps:\n  - run: npm ci\n  - run: npm install\n'),
    /npm install/,
  );
});
