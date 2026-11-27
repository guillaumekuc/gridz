// Photoshop loads one host script (CSXS/manifest.xml ScriptPath). The source
// is split (Host/gridz.jsx, Host/photoshop.jsx, core/); this joins it into
// Host/hostScript.jsx, which is committed so the extension folder works as
// is. --check: fail when the committed file differs from the sources.
const fileSystem = require('fs');
const path = require('path');

const WINDOWS_LINE_ENDING = /\r\n/g;
const INCLUDE_LINE = /^[ \t]*\/\/@include\s+"([^"]+)"[ \t]*$/gm;
const hostFolder = path.join(
  __dirname,
  '..',
  'com.guillaumekuc.gridz',
  'Host',
);
const sourceFile = path.join(hostFolder, 'gridz.jsx');
const builtFile = path.join(hostFolder, 'hostScript.jsx');
const HEADER =
  '// Built from Host/gridz.jsx, Host/photoshop.jsx and core/ by ' +
  '`npm run build`.\n// Edit those, not this file.\n';

function readText(file) {
  return fileSystem.readFileSync(file, 'utf8').replace(WINDOWS_LINE_ENDING, '\n');
}

// `//@include "file"` lines replaced by the file, relative to the including
// one, as ExtendScript would.
function inline(file) {
  const folder = path.dirname(file);

  return readText(file).replace(INCLUDE_LINE, (line, included) =>
    inline(path.join(folder, included)).trimEnd(),
  );
}

function buildHost() {
  return HEADER + inline(sourceFile);
}

function readBuilt() {
  if (!fileSystem.existsSync(builtFile)) {
    return '';
  }

  return readText(builtFile);
}

function main() {
  const built = buildHost();
  if (!process.argv.includes('--check')) {
    fileSystem.writeFileSync(builtFile, built);
    console.log('build: Host/hostScript.jsx written');
    return;
  }
  if (readBuilt() !== built) {
    console.error('build: Host/hostScript.jsx is stale: run npm run build');
    process.exit(1);
  }

  console.log('build: Host/hostScript.jsx is current');
}

main();
