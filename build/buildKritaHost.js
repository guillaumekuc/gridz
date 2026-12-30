// Krita runs the CEP facade (Host/gridz.jsx) unchanged in a QJSEngine: core/,
// the Krita adapter (gridz-krita/src) in the place of Host/photoshop.jsx,
// then the facade, the curved grids over it (gridz-krita/src/curved.js), the
// printed grids' names (gridz-krita/src/printedNames.js) and the preview's rays
// (gridz-krita/src/matchPreview.js), joined into gridz-krita/gridz/host.js. Committed so the
// plugin folder installs as is. --check: fail when it differs from the sources.
const fileSystem = require('fs');
const path = require('path');

const WINDOWS_LINE_ENDING = /\r\n/g;
const rootFolder = path.join(__dirname, '..');
const sourceFiles = [
  'core/geometry.js',
  'core/rays.js',
  'core/solve.js',
  'core/curves.js',
  'gridz-krita/src/app.js',
  'gridz-krita/src/krita.js',
  'com.guillaumekuc.gridz/Host/gridz.jsx',
  'gridz-krita/src/curved.js',
  'gridz-krita/src/printedNames.js',
  'gridz-krita/src/matchPreview.js',
].map((name) => path.join(rootFolder, name));
const builtFile = path.join(rootFolder, 'gridz-krita', 'gridz', 'host.js');
const HEADER =
  '// Built from core/, gridz-krita/src/ and com.guillaumekuc.gridz/Host/gridz.jsx\n' +
  '// by `npm run build`. Edit those, not this file.\n' +
  '/* eslint-disable */\n';

function readText(file) {
  return fileSystem.readFileSync(file, 'utf8').replace(WINDOWS_LINE_ENDING, '\n');
}

function buildKritaHost() {
  return HEADER + sourceFiles.map((file) => readText(file).trimEnd()).join('\n\n') + '\n';
}

function readBuilt() {
  if (!fileSystem.existsSync(builtFile)) {
    return '';
  }

  return readText(builtFile);
}

function main() {
  const built = buildKritaHost();
  if (!process.argv.includes('--check')) {
    fileSystem.mkdirSync(path.dirname(builtFile), { recursive: true });
    fileSystem.writeFileSync(builtFile, built);
    console.log('build: gridz-krita/gridz/host.js written');
    return;
  }
  if (readBuilt() !== built) {
    console.error('build: gridz-krita/gridz/host.js is stale: run npm run build');
    process.exit(1);
  }

  console.log('build: gridz-krita/gridz/host.js is current');
}

module.exports = { buildKritaHost };

if (require.main === module) {
  main();
}
