// The UXP plugin loads modules (require), not ExtendScript includes: core/
// is joined into com.guillaumekuc.gridz-uxp/host/core.js, a CommonJS module
// exporting the `Gridz` namespace (geometry, rays, curves, solve). Committed so the
// plugin folder loads as is. --check: fail when it differs from core/.
const fileSystem = require('fs');
const path = require('path');

const WINDOWS_LINE_ENDING = /\r\n/g;
const rootFolder = path.join(__dirname, '..');
const coreFiles = ['geometry.js', 'rays.js', 'curves.js', 'solve.js'].map((name) =>
  path.join(rootFolder, 'core', name),
);
const builtFile = path.join(
  rootFolder,
  'com.guillaumekuc.gridz-uxp',
  'host',
  'core.js',
);
const HEADER =
  '// Built from core/ by `npm run build`. Edit core/, not this file.\n' +
  '/* eslint-disable */\n';
const FOOTER = '\nmodule.exports = Gridz;\n';

function readText(file) {
  return fileSystem.readFileSync(file, 'utf8').replace(WINDOWS_LINE_ENDING, '\n');
}

function buildCore() {
  return HEADER + coreFiles.map((file) => readText(file).trimEnd()).join('\n\n') + FOOTER;
}

function readBuilt() {
  if (!fileSystem.existsSync(builtFile)) {
    return '';
  }

  return readText(builtFile);
}

function main() {
  const built = buildCore();
  if (!process.argv.includes('--check')) {
    fileSystem.mkdirSync(path.dirname(builtFile), { recursive: true });
    fileSystem.writeFileSync(builtFile, built);
    console.log('build: gridz-uxp/host/core.js written');
    return;
  }
  if (readBuilt() !== built) {
    console.error('build: gridz-uxp/host/core.js is stale: run npm run build');
    process.exit(1);
  }

  console.log('build: gridz-uxp/host/core.js is current');
}

main();
