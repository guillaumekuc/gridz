// The host script as Photoshop loads it: the built Host/hostScript.jsx
// (npm run build joins the sources into it).
const fileSystem = require('fs');
const path = require('path');

const hostFile = path.join(
  __dirname,
  '..',
  '..',
  'com.guillaumekuc.gridz',
  'Host',
  'hostScript.jsx',
);

function readHostSource() {
  return fileSystem.readFileSync(hostFile, 'utf8');
}

module.exports = { readHostSource };
