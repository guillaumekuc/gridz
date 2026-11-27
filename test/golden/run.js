// Golden test of the host geometry: given the recorded output of the original
// hostScript.jsx, the current one must draw the same grids. Run with
// --record to rewrite expected.json (only when a change is intended).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const photoshopStub = require('./photoshopStub.js');
const scenarios = require('./scenarios.js');

const hostDirectory = path.join(
  __dirname,
  '..',
  '..',
  'com.guillaumekuc.gridz',
  'Host',
);
const expectedFile = path.join(__dirname, 'expected.json');

function readHostSource() {
  return fs.readFileSync(path.join(hostDirectory, 'hostScript.jsx'), 'utf8');
}

function runScenario(scenario, hostSource) {
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = vm.createContext(stub.globals);
  vm.runInContext(hostSource, context);
  vm.runInContext(`maxNumberOfRays=${scenario.rayCount}`, context);
  vm.runInContext(`receiveVars(${JSON.stringify(scenario.vars)})`, context);
  vm.runInContext('getCanvas(); update(); fetchFromPath();', context);

  return JSON.parse(JSON.stringify(stub.recorded));
}

function runAll() {
  const hostSource = readHostSource();

  return scenarios
    .buildScenarios()
    .map((scenario) => runScenario(scenario, hostSource));
}

function main() {
  const actual = runAll();
  if (process.argv.includes('--record')) {
    fs.writeFileSync(expectedFile, JSON.stringify(actual));
    console.log(`golden: recorded ${actual.length} scenarios`);
    return;
  }

  const expected = JSON.parse(fs.readFileSync(expectedFile, 'utf8'));
  assert.deepStrictEqual(actual, expected);
  console.log(`golden: ${actual.length} scenarios match`);
}

main();
