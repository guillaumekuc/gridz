// Golden test of the host: given the recorded output of the original
// hostScript.jsx, the current one must draw the same grids, after a panel
// update, a Grab and a Perspective Match. Run with --record to rewrite
// expected.json (only when a change is intended). Also checks the draft grid
// drawn while scrubbing: fewer rays, same handles, and the next update draws
// the full grid again.
const fileSystem = require('fs');
const path = require('path');
const virtualMachine = require('vm');
const assert = require('assert');
const photoshopStub = require('./photoshopStub.js');
const scenarios = require('./scenarios.js');
const hostSource = require('./hostSource.js');
const hostCalls = require('./hostCalls.js');
const userPaths = require('./userPaths.js');

const expectedFile = path.join(__dirname, 'expected.json');
const runners = { grid: runGrid, grab: runGrab, match: runMatch };

function drawGrid(scenario, context) {
  virtualMachine.runInContext(hostCalls.setRayCount(scenario.rayCount), context);
  virtualMachine.runInContext(hostCalls.receiveVars(scenario.vars), context);
  virtualMachine.runInContext(hostCalls.drawGrid, context);
}

function runGrid(scenario, context) {
  drawGrid(scenario, context);
  virtualMachine.runInContext(hostCalls.fetchFromPath, context);
}

function runGrab(scenario, context, stub) {
  drawGrid(scenario, context);
  virtualMachine.runInContext(hostCalls.grabInit, context);
  userPaths.moveGrabHandles(stub.globals.app, scenario.move);
  virtualMachine.runInContext(hostCalls.receiveVars(scenario.vars), context);
  virtualMachine.runInContext(hostCalls.grab, context);
}

function runMatch(scenario, context, stub) {
  drawGrid(scenario, context);
  userPaths.addMatchPaths(stub.globals.app, scenario.input);
  virtualMachine.runInContext(hostCalls.perspectiveMatch, context);
}

function runScenario(scenario, source) {
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  virtualMachine.runInContext(source, context);
  runners[scenario.kind](scenario, context, stub);

  return JSON.parse(JSON.stringify(stub.recorded));
}

function runAll() {
  const source = hostSource.readHostSource();

  return scenarios
    .buildScenarios()
    .map((scenario) => runScenario(scenario, source));
}

function draftThenUpdate(scenario, source) {
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  virtualMachine.runInContext(source, context);
  drawGrid(scenario, context);
  virtualMachine.runInContext(hostCalls.draft, context);
  virtualMachine.runInContext(hostCalls.update, context);

  return JSON.parse(JSON.stringify(stub.recorded.paths));
}

// Scrubbing before the first Generate draws nothing.
function checkNoDraftWithoutGrid(scenario, source) {
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  virtualMachine.runInContext(source, context);
  virtualMachine.runInContext(hostCalls.receiveVars(scenario.vars), context);
  virtualMachine.runInContext(hostCalls.draft, context);
  assert.deepStrictEqual(stub.recorded.paths, []);
}

const HANDLE_COUNT = 4;

function checkDrafts(expected) {
  const source = hostSource.readHostSource();
  const gridScenarios = scenarios
    .buildScenarios()
    .filter((scenario) => scenario.kind === 'grid');
  gridScenarios.forEach((scenario, index) => {
    const [full, draft, fullAgain] = draftThenUpdate(scenario, source);
    const handles = (grid) => grid.subPaths.slice(0, HANDLE_COUNT);
    assert.deepStrictEqual(full, expected[index].paths[0]);
    assert.deepStrictEqual(handles(draft), handles(full));
    assert.ok(draft.subPaths.length <= full.subPaths.length);
    assert.deepStrictEqual(fullAgain, full);
  });
  checkNoDraftWithoutGrid(gridScenarios[0], source);
  console.log(`golden: ${gridScenarios.length} draft grids checked, none before Generate`);
}

// A crop of 300 px left and 200 px top, to 1200 x 700: Photoshop shifts the
// grid path and shrinks the canvas; reframe reads the camera back, the
// printed grids' group follows, and the rotations stay.
function checkReframe(source) {
  const scenario = scenarios.buildScenarios()[1];
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  const app = stub.globals.app;
  const group = { typename: 'LayerSet', name: 'Perspective [960, 540, 60, v]', layers: [] };
  virtualMachine.runInContext(source, context);
  drawGrid(scenario, context);
  app.activeDocument.layers.push(group);
  assert.strictEqual(virtualMachine.runInContext("Gridz.reframe('history')", context), '');
  userPaths.cropDocument(app, { left: 300, top: 200, width: 1200, height: 700 });
  const values = virtualMachine.runInContext("Gridz.reframe('crop')", context).split(',');
  const fovDegrees = Math.round((2 * Math.atan(350 / (540 / Math.tan(Math.PI / 6))) * 180) / Math.PI);
  assert.deepStrictEqual(values.slice(0, 3).map(Number), [660, 340, fovDegrees]);
  assert.deepStrictEqual(values.slice(3, 6).map(Number), [scenario.vars.rxDeg, scenario.vars.ryDeg, scenario.vars.rzDeg]);
  assert.strictEqual(group.name, `Perspective [660, 340, ${fovDegrees}, v]`);
  assert.strictEqual(virtualMachine.runInContext("Gridz.reframe('history')", context), '');
  console.log('golden: crop followed (center of vision, field of view, printed group)');
}

function main() {
  const actual = runAll();
  if (process.argv.includes('--record')) {
    fileSystem.writeFileSync(expectedFile, JSON.stringify(actual));
    console.log(`golden: recorded ${actual.length} scenarios`);
    return;
  }

  const expected = JSON.parse(fileSystem.readFileSync(expectedFile, 'utf8'));
  assert.deepStrictEqual(actual, expected);
  console.log(`golden: ${actual.length} scenarios match`);
  checkDrafts(expected);
  checkReframe(hostSource.readHostSource());
}

main();
