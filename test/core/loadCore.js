// The core files as the host loads them: plain scripts sharing the `Gridz`
// global, run here in a fresh context of their own.
const fileSystem = require('fs');
const path = require('path');
const virtualMachine = require('vm');

const coreFolder = path.join(__dirname, '..', '..', 'core');
const CORE_FILES = ['geometry.js', 'rays.js', 'curves.js', 'solve.js'];

function loadCore() {
  const context = virtualMachine.createContext({});
  for (const file of CORE_FILES) {
    const source = fileSystem.readFileSync(path.join(coreFolder, file), 'utf8');
    virtualMachine.runInContext(source, context, { filename: file });
  }

  return context.Gridz;
}

module.exports = { loadCore };
