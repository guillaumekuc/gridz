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

const kritaHostFile = path.join(__dirname, '..', '..', 'gridz-krita', 'gridz', 'host.js');

function readHostSource() {
  return fileSystem.readFileSync(hostFile, 'utf8');
}

// The Krita plugin's host script (built from core/, the Krita adapter and
// Host/gridz.jsx).
function readKritaHostSource() {
  return fileSystem.readFileSync(kritaHostFile, 'utf8');
}

module.exports = { readHostSource, readKritaHostSource };
