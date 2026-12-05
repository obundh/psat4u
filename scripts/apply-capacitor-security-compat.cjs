const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

// Capacitor 6 keeps the app's Android 6 / Java 17 contract. Its old CJS
// default imports need namespace wrappers for the patched tar/rimraf majors.
const manifestPath = require.resolve('@capacitor/cli/package.json');
const cliRoot = path.dirname(manifestPath);
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.version, '6.2.4', 'Review the compatibility patch before changing Capacitor CLI');

const fixes = [
  ['dist/util/template.js', 'tar', '64d77b29a7d6116d3e86441a009824b3bb9b7e3cca8153f502b76ff23132f440', '1b257841750eb7ead66abfd2cdc5f763952fc515bdb3c50a08efce3f74154d0d'],
  ['dist/ios/build.js', 'rimraf', 'bf064518ae1d6cc8b547f6385d48195840d1032064121aba557aee2397b51a67', 'a20c1a41eee5e2499fc33488429e93c720a014ecc2430398de1bf7c49e0df8f9'],
  ['dist/tasks/migrate.js', 'rimraf', '77392919760cb894fe52471142671581787bf9b2670ad681006eeb31610bc1b5', '2941fd2c68b60b87e7414bc2e3bfa9a17c40b065e92a3c5dbcea9cd8e757a8ae'],
];
const sha256 = (source) => createHash('sha256').update(source).digest('hex');
const updates = fixes.map(([relativePath, dependency, originalHash, patchedHash]) => {
  const installed = require(require.resolve(dependency, { paths: [cliRoot] }));
  assert.equal(typeof installed[dependency === 'tar' ? 'extract' : 'sync'], 'function');
  const file = path.join(cliRoot, relativePath);
  const original = `const ${dependency}_1 = tslib_1.__importDefault(require("${dependency}"));`;
  const patched = `const ${dependency}_1 = { default: require("${dependency}") };`;
  const source = fs.readFileSync(file, 'utf8');
  const digest = sha256(source);
  assert(digest === originalHash || digest === patchedHash, `Unexpected Capacitor source: ${relativePath}`);
  if (source.includes(patched)) {
    assert.equal(source.split(patched).length, 2, `Unexpected patched import: ${relativePath}`);
    assert(!source.includes(original), `Mixed imports: ${relativePath}`);
    return [file, source];
  }
  assert.equal(source.split(original).length, 2, `Unexpected Capacitor import: ${relativePath}`);
  const updated = source.replace(original, patched);
  assert.equal(sha256(updated), patchedHash, `Unexpected patch output: ${relativePath}`);
  return [file, updated];
});

// Validate every expected import before changing any installed file.
for (const [file, source] of updates) fs.writeFileSync(file, source);
console.log('Applied Capacitor 6 compatibility imports for patched tar/rimraf.');
