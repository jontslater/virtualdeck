#!/usr/bin/env node
/**
 * Ensures version and electron-builder publish settings stay aligned with GitHub Releases.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const pkg = require('./package.json');
const build = pkg.build || {};

console.log('🧪 release metadata tests\n');

assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'package.json version must be semver x.y.z');
assert.ok(build.publish && build.publish.provider === 'github', 'build.publish must target GitHub');
assert.strictEqual(build.publish.owner, 'jontslater');
assert.strictEqual(build.publish.repo, 'virtualdeck');
// Veedries friend edition publishes veedries.yml — never overwrite main latest.yml from this branch.
if (build.appId === 'com.virtualdeck.veedries') {
  assert.strictEqual(build.publish.channel, 'veedries', 'Veedries builds must use publish.channel=veedries');
  assert.strictEqual(build.publish.releaseType, 'prerelease');
  assert.ok(
    fs.existsSync(path.join(__dirname, '.github', 'workflows', 'release-veedries.yml')),
    'release-veedries.yml must exist',
  );
  assert.ok(
    fs.existsSync(path.join(__dirname, 'docs', 'VEEDRIES_UPDATES.md')),
    'docs/VEEDRIES_UPDATES.md must exist',
  );
}

const win = build.win || {};
assert.ok(win.artifactName, 'win.artifactName must be set for stable latest.yml paths');
assert.ok(win.artifactName.includes('${version}'), 'artifactName must include ${version}');
// Standalone Veedries friend edition uses a distinct installer artifact name.
assert.ok(
  win.artifactName.includes('VeedriesEdition') || win.artifactName === 'VirtualDeck-Setup-${version}.${ext}',
  'artifactName must be standard or VeedriesEdition variant',
);

const repoField = pkg.repository && (pkg.repository.url || pkg.repository);
assert.ok(String(repoField).includes('jontslater/virtualdeck'), 'repository URL must point at jontslater/virtualdeck');

const scripts = pkg.scripts || {};
assert.ok(
  String(scripts['build:win']).includes('--publish never'),
  'build:win must pass --publish never (package.json has build.publish; CI must not require GH_TOKEN)',
);
assert.ok(
  String(scripts['build:win:with-raven']).includes('--publish never'),
  'build:win:with-raven must pass --publish never for test-installer and local builds',
);
if (build.appId === 'com.virtualdeck.veedries') {
  assert.ok(scripts['build:win:publish'].includes('refuse-main-publish'));
  assert.ok(scripts['build:win:publish:raven'].includes('refuse-main-publish'));
} else {
assert.ok(
  String(scripts['build:win:publish']).includes('--publish always'),
  'tag release must use build:win:publish with --publish always',
);
assert.ok(
  String(scripts['build:win:publish:raven']).includes('--publish always'),
  'tag release with Raven must use build:win:publish:raven with --publish always',
);
}

const versioningDoc = path.join(__dirname, 'docs', 'VERSIONING.md');
assert.ok(fs.existsSync(versioningDoc), 'docs/VERSIONING.md must exist');

console.log('✅ package.json version:', pkg.version);
console.log('✅ artifactName:', win.artifactName);
console.log('\n✅ release metadata tests passed');
