// The host script as Photoshop reads it: `//@include` lines replaced by the
// files they name, relative to the including file, as ExtendScript does.
const fileSystem = require('fs');
const path = require('path');

const INCLUDE_LINE = /^\s*\/\/@include\s+"([^"]+)"\s*$/gm;
const hostFile = path.join(
  __dirname,
  '..',
  '..',
  'com.guillaumekuc.gridz',
  'Host',
  'hostScript.jsx',
);

function inline(file) {
  const source = fileSystem.readFileSync(file, 'utf8');
  const folder = path.dirname(file);

  return source.replace(INCLUDE_LINE, (line, included) =>
    inline(path.join(folder, included)),
  );
}

function readHostSource() {
  return inline(hostFile);
}

module.exports = { readHostSource };
