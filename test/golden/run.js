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

const GRID_PATH = 'Gridz';

function gridHandles(app) {
  const grid = app.activeDocument.pathItems.getByName(GRID_PATH);

  return grid.subPathItems.slice(0, HANDLE_COUNT).map((subPath) => subPath.pathPoints[0].anchor);
}

// Every anchor and bezier handle of the grid path.
function gridCoordinates(app) {
  const grid = app.activeDocument.pathItems.getByName(GRID_PATH);

  return grid.subPathItems.flatMap((subPath) =>
    subPath.pathPoints.flatMap((point) => [...point.anchor, ...point.rightDirection]));
}

// A crop of 300 px left and 200 px top, to 1200 x 700, then a 90° clockwise
// rotation. Scenario 10 (rx 0, ry 0) has its left and top vanishing points at infinity,
// written as directions: no infinite coordinate for Photoshop to stroke or
// turn into NaN. Reframe keeps the rotations, moves the center of vision,
// redraws the grid on the new canvas and renames the printed group.
function checkReframe(source) {
  const scenario = scenarios.buildScenarios()[10];
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  const app = stub.globals.app;
  const group = { typename: 'LayerSet', name: 'Perspective [0, 0, 60, v]', layers: [] };
  const rotations = [scenario.vars.rxDeg, scenario.vars.ryDeg, scenario.vars.rzDeg];
  virtualMachine.runInContext(source, context);
  drawGrid(scenario, context);
  assert.ok(gridCoordinates(app).every(Number.isFinite), 'no infinite or NaN coordinate in the grid path');
  app.activeDocument.layers.push(group);
  assert.strictEqual(virtualMachine.runInContext("Gridz.reframe('history')", context), '');
  assert.strictEqual(virtualMachine.runInContext("Gridz.reframe('imageSize')", context), '',
    'a resolution-only Image Size (same pixels) is not followed');
  userPaths.cropDocument(app, { left: 300, top: 200, width: 1200, height: 700 });
  assert.ok(gridCoordinates(app).every(Number.isFinite), 'the crop keeps every coordinate finite');
  const values = virtualMachine.runInContext("Gridz.reframe('crop', 0)", context).split(',');
  const radius = 540 / Math.tan(Math.PI / 6);
  const fovDegrees = Math.round((2 * Math.atan(350 / radius) * 180) / Math.PI);
  assert.deepStrictEqual(values.slice(0, 3).map(Number), [660, 340, fovDegrees]);
  assert.deepStrictEqual(values.slice(3, 6).map(Number), rotations);
  assert.strictEqual(group.name, `Perspective [10, 3, ${fovDegrees}, v]`);
  assert.deepStrictEqual([...gridHandles(app)[0]], [660, 340]);
  assert.ok(!gridHandles(app).flat().some(Number.isNaN), 'the grid is redrawn on the cropped canvas');
  assert.strictEqual(virtualMachine.runInContext("Gridz.reframe('history')", context), '');

  userPaths.rotateDocumentClockwise(app);
  const turned = virtualMachine.runInContext("Gridz.reframe('rotate', 90)", context).split(',');
  const turnedFov = Math.round((2 * Math.atan(600 / radius) * 180) / Math.PI);
  assert.deepStrictEqual(turned.slice(0, 6).map(Number), [360, 660, turnedFov, 0, 0, 90]);
  assert.strictEqual(group.name, `Perspective [3, -10, ${turnedFov}, v]`);
  console.log('golden: crop and rotation followed (rotations kept, grid redrawn, printed group)');
}

// An undone redraw: Photoshop brings the previous grid path back, the
// canvas unchanged. A history select reads it back, so the panel gets the
// previous values; once read, the same path answers ''.
function checkUndoneRedraw(source) {
  const scenario = scenarios.buildScenarios()[0];
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  const app = stub.globals.app;
  virtualMachine.runInContext(source, context);
  drawGrid(scenario, context);
  const { cvx, cvy, fovDeg, rxDeg, ryDeg, rzDeg } = scenario.vars;
  const previousGrid = app.activeDocument.pathItems.getByName(GRID_PATH).subPathItems;
  const turned = { ...scenario.vars, ryDeg: scenario.vars.ryDeg + 20,
    ryRad: scenario.vars.ryRad + (20 * Math.PI) / 180, cvx: scenario.vars.cvx + 50 };
  virtualMachine.runInContext(hostCalls.receiveVars(turned), context);
  virtualMachine.runInContext(hostCalls.update, context);
  assert.strictEqual(virtualMachine.runInContext("Gridz.reframe('history')", context), '',
    'the redraw itself (path = panel values) sends nothing');
  app.activeDocument.pathItems.getByName(GRID_PATH).subPathItems = previousGrid;
  const undone = virtualMachine.runInContext("Gridz.reframe('history')", context).split(',').slice(0, 6).map(Number);
  assert.deepStrictEqual(undone.map(Math.round), [cvx, cvy, fovDeg, rxDeg, ryDeg, rzDeg].map(Math.round),
    'undo: the previous values come back');
  assert.strictEqual(virtualMachine.runInContext("Gridz.reframe('history')", context), '');
  console.log('golden: an undone redraw brings its values back');
}

// Photoshop's history, just enough for inHistoryStep: suspendHistory adds a
// state (dropping the undone ones after the shown state), and showing an
// older state undoes to it.
function addHistory(app, context) {
  const document = app.activeDocument;
  const states = [{ name: 'Open' }];
  let shown = 0;
  document.historyStates = states;
  Object.defineProperty(document, 'activeHistoryState', {
    get: () => states[shown],
    set: (state) => {
      shown = states.indexOf(state);
    },
  });
  document.suspendHistory = (name, script) => {
    states.splice(shown + 1);
    virtualMachine.runInContext(script, context);
    states.push({ name });
    shown = states.length - 1;
  };
  document.addUserStep = (name) => {
    states.splice(shown + 1);
    states.push({ name });
    shown = states.length - 1;
  };

  return () => states.map((state) => state.name);
}

// Previews and commits: a scrub (drafts, then the update at release) leaves
// one "Gridz: redraw" step; a step of the user's in between is never reverted.
function checkScrubHistory(source) {
  const scenario = scenarios.buildScenarios()[0];
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  const app = stub.globals.app;
  virtualMachine.runInContext(source, context);
  drawGrid(scenario, context);
  const history = addHistory(app, context);
  ['draft', 'draft', 'draft', 'update'].forEach((call) => virtualMachine.runInContext(hostCalls[call], context));
  assert.deepStrictEqual(history(), ['Open', 'Gridz: redraw']);
  virtualMachine.runInContext(hostCalls.update, context);
  assert.deepStrictEqual(history(), ['Open', 'Gridz: redraw', 'Gridz: redraw'], 'a commit never replaces a commit');
  virtualMachine.runInContext(hostCalls.draft, context);
  app.activeDocument.addUserStep('Brush Tool');
  virtualMachine.runInContext(hostCalls.update, context);
  assert.deepStrictEqual(history(), ['Open', 'Gridz: redraw', 'Gridz: redraw', 'Gridz: preview', 'Brush Tool', 'Gridz: redraw']);
  console.log('golden: one history step per scrub, user steps kept');
}

// The host's answer to a preview or a Match: "states|message|camera|note".
function matchAnswer(text) {
  const [states, message, camera, note] = String(text).split('|');

  return { states: states ? states.split(',') : [], message, camera: camera ? camera.split(',') : [], note };
}

function guidesOf(app, count) {
  return app.activeDocument.pathItems.getByName(`guides ${count}VP [Gridz]`);
}

function hasPath(app, name) {
  try {
    app.activeDocument.pathItems.getByName(name);
    return true;
  } catch {
    return false;
  }
}

// Every guide line lies on one of the grid's rays: both its ends on the
// line through one grid segment.
function guidesOnGrid(app, count) {
  const segments = app.activeDocument.pathItems.getByName(GRID_PATH).subPathItems.slice(HANDLE_COUNT)
    .map((subPath) => subPath.pathPoints.map((point) => point.anchor));
  const offLine = ([[startX, startY], [endX, endY]], [pointX, pointY]) =>
    Math.abs((endX - startX) * (pointY - startY) - (endY - startY) * (pointX - startX)) /
    Math.hypot(endX - startX, endY - startY);

  return guidesOf(app, count).subPathItems.every((subPath) => segments.some((segment) =>
    segment.length === 2 && Math.hypot(segment[1][0] - segment[0][0], segment[1][1] - segment[0][1]) > 0 &&
    subPath.pathPoints.every((point) => offLine(segment, point.anchor) < 1e-6)));
}

// Guides seeded from a grid lie on its rays and give that grid back on Match, with 3, 2 or 1
// vanishing points. Preview: only when a guide moved, in its own path, each
// preview replacing the last, and Match replacing the last preview.
function checkGuides(source) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'match');
  const expectedByCount = {
    3: [400, 600, 60, 60, 30, 15],
    2: [400, 600, 60, 60, 30, 15],
    1: [400, 600, 60, 60, 30, 15],
  };
  const modeByCount = { 3: 'orthocenter', 2: 'canvas', 1: 'canvas' };
  for (const count of [3, 2, 1]) {
    const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
    const context = virtualMachine.createContext(stub.globals);
    const app = stub.globals.app;
    virtualMachine.runInContext(source, context);
    drawGrid(scenario, context);
    const history = addHistory(app, context);
    virtualMachine.runInContext(`Gridz.showGuides(${count}, '${modeByCount[count]}')`, context);
    assert.strictEqual(guidesOf(app, count).subPathItems.length, 2 * count);
    assert.ok(guidesOnGrid(app, count), `${count} VP: each guide lies on a grid ray`);
    const live = () => virtualMachine.runInContext(`Gridz.matchPreview('${modeByCount[count]}')`, context);
    const first = matchAnswer(live());
    assert.deepStrictEqual(first.states, Array(count).fill('ok'), `${count} VP: every pair valid`);
    assert.deepStrictEqual(first.camera.slice(0, 6).map(Number), expectedByCount[count],
      `${count} VP: the seeded guides give the grid back`);
    assert.ok(hasPath(app, 'preview [Gridz]'), 'the preview is a path of its own');
    assert.strictEqual(guidesOf(app, count).subPathItems.length, 2 * count, 'the guides path holds the guides only');
    assert.strictEqual(live(), '', 'no preview while the guides stay');
    const end = guidesOf(app, count).subPathItems[0].pathPoints[1];
    end.anchor = [end.anchor[0] + 6, end.anchor[1] - 9];
    assert.notStrictEqual(live(), '', 'a moved guide is previewed');
    virtualMachine.runInContext(`Gridz.perspectiveMatch('${modeByCount[count]}')`, context);
    assert.deepStrictEqual(history(), ['Open', 'Gridz: guides', 'Gridz: match'], `${count} VP history`);
    assert.strictEqual(guidesOf(app, count).subPathItems.length, 2 * count, 'Match keeps the guide lines');
    assert.ok(!hasPath(app, 'preview [Gridz]'), 'Match deletes the preview');
    assert.ok(!stub.recorded.events.some((event) => event.type === 'alert'), `${count} VP: no alert`);
  }
  console.log('golden: guides seeded, previewed and matched with 3, 2 and 1 vanishing points');
}

// The count changed: the pairs there are kept (VP 1 first), missing ones
// seeded. Reset seeds one pair again. Parallel lines mark their VP; 3 VPs
// solve at the orthocentre whatever the mode; Manual (1 or 2 VPs) adds a
// center point to the guides. Cancel deletes the guides and the preview.
function checkGuideEdits(source) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'match');
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  const app = stub.globals.app;
  const run = (code) => virtualMachine.runInContext(code, context);
  const anchors = (count) => guidesOf(app, count).subPathItems
    .map((subPath) => subPath.pathPoints.map((point) => [...point.anchor]));
  run(source);
  drawGrid(scenario, context);
  run("Gridz.showGuides(3, 'orthocenter')");
  const three = anchors(3);
  run("Gridz.showGuides(2, 'canvas')");
  assert.ok(!hasPath(app, 'guides 3VP [Gridz]'));
  assert.deepStrictEqual(anchors(2), three.slice(0, 4), '3 to 2 keeps VP 1 and VP 2');
  run("Gridz.showGuides(3, 'orthocenter')");
  assert.deepStrictEqual(anchors(3).slice(0, 4), three.slice(0, 4), '2 to 3 keeps them and seeds VP 3');

  const moved = guidesOf(app, 3).subPathItems[2].pathPoints[1];
  moved.anchor = [moved.anchor[0] + 40, moved.anchor[1] + 40];
  run('Gridz.resetGuide(1)');
  assert.deepStrictEqual(anchors(3), three, 'reset seeds VP 2 again, the others kept');

  const second = guidesOf(app, 3).subPathItems[3];
  const [start, stop] = guidesOf(app, 3).subPathItems[2].pathPoints.map((point) => point.anchor);
  second.pathPoints[0].anchor = [start[0], start[1] + 50];
  second.pathPoints[1].anchor = [stop[0], stop[1] + 50];
  const parallel = matchAnswer(run("Gridz.matchPreview('orthocenter')"));
  assert.deepStrictEqual(parallel.states, ['ok', 'parallel', 'ok']);
  assert.strictEqual(parallel.message.indexOf('Right: '), 0);
  assert.deepStrictEqual(parallel.camera, []);
  run('Gridz.resetGuide(1)');
  const threeAnswer = matchAnswer(run("Gridz.matchPreview('canvas')"));
  assert.deepStrictEqual(threeAnswer.states, ['ok', 'ok', 'ok'], '3 VPs always solve at the orthocentre');
  assert.strictEqual(threeAnswer.camera.length, 9);
  run("Gridz.setMatchCenter('manual')");
  assert.strictEqual(guidesOf(app, 3).subPathItems.length, 6, 'no center point with 3 VPs');

  // Manual with 2 VPs: a one-point sub path after the pairs, read as the
  // center of vision; another choice removes it, Match keeps it.
  run("Gridz.showGuides(2, 'canvas')");
  run("Gridz.setMatchCenter('manual')");
  const pointPath = () => guidesOf(app, 2).subPathItems[4];
  assert.strictEqual(guidesOf(app, 2).subPathItems.length, 5, 'Manual adds the center point');
  assert.strictEqual(pointPath().pathPoints.length, 1);
  const canvas = scenario.canvas;
  pointPath().pathPoints[0].anchor = [canvas.width / 2 + 30, canvas.height / 2 - 20];
  const manual = matchAnswer(run("Gridz.matchPreview('manual')"));
  assert.deepStrictEqual(manual.states, ['ok', 'ok']);
  assert.deepStrictEqual(manual.camera.slice(0, 2).map(Number),
    [Math.round(canvas.width / 2 + 30), Math.round(canvas.height / 2 - 20)], 'the point is the center of vision');
  run("Gridz.setMatchCenter('canvas')");
  assert.strictEqual(guidesOf(app, 2).subPathItems.length, 4, 'Midpoint removes the center point');
  run("Gridz.setMatchCenter('manual')");
  run("Gridz.perspectiveMatch('manual')");
  assert.strictEqual(guidesOf(app, 2).subPathItems.length, 5, 'Match keeps the center point');

  run('Gridz.cancelMatch()');
  assert.ok(!hasPath(app, 'guides 2VP [Gridz]') && !hasPath(app, 'preview [Gridz]'), 'Cancel deletes both paths');
  console.log('golden: count change keeps pairs, reset, invalid pairs, manual center point, cancel');
}

// Persp. Match open then Match: the previews and the user's guide drags
// since it opened fold into the one "Gridz: match" step. Another tool picked
// meanwhile drops the fold (a brush stroke may be there).
function checkLiveFold(source) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'match');
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  const app = stub.globals.app;
  const run = (code) => virtualMachine.runInContext(code, context);
  virtualMachine.runInContext(source, context);
  drawGrid(scenario, context);
  const history = addHistory(app, context);
  const dragGuide = (offset) => {
    const end = guidesOf(app, 3).subPathItems[0].pathPoints[1];
    end.anchor = [end.anchor[0] + offset, end.anchor[1] - offset];
    app.activeDocument.addUserStep('Drag Anchor');
  };
  run("Gridz.showGuides(3, 'orthocenter')");
  run('Gridz.liveStart()');
  run("Gridz.matchPreview('orthocenter')");
  dragGuide(6);
  assert.notStrictEqual(run("Gridz.matchPreview('orthocenter')"), '');
  dragGuide(4);
  assert.notStrictEqual(run("Gridz.matchPreview('orthocenter')"), '');
  run("Gridz.perspectiveMatch('orthocenter')");
  assert.deepStrictEqual(history(), ['Open', 'Gridz: guides', 'Gridz: match'], 'previews folded into Match');

  run("Gridz.showGuides(3, 'orthocenter')");
  run('Gridz.liveStart()');
  dragGuide(3);
  run("Gridz.matchPreview('orthocenter')");
  run("Gridz.selectTool('paintbrushTool')");
  assert.ok(matchAnswer(run("Gridz.matchPreview('orthocenter')")).note, 'another tool drops the fold');
  app.activeDocument.addUserStep('Brush Tool');
  run("Gridz.perspectiveMatch('orthocenter')");
  assert.deepStrictEqual(history(), ['Open', 'Gridz: guides', 'Gridz: match', 'Drag Anchor',
    'Gridz: match preview', 'Brush Tool', 'Gridz: match'], 'nothing folded over a brush stroke');
  console.log('golden: previews fold into Match, another tool drops the fold');
}

// Density: the ray count is kept even and between 24 and 180, whatever the
// panel sends; a denser grid has more sub paths, a capped one no more.
function checkDensity(source) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'grid');
  const subPathsAt = (rayCount) => {
    const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
    const context = virtualMachine.createContext(stub.globals);
    virtualMachine.runInContext(source, context);
    drawGrid({ ...scenario, rayCount }, context);

    return stub.globals.app.activeDocument.pathItems.getByName('Gridz').subPathItems.length;
  };
  assert.ok(subPathsAt(100) > subPathsAt(40), 'a denser grid has more rays');
  assert.strictEqual(subPathsAt(5000), subPathsAt(180), 'capped at 180');
  assert.strictEqual(subPathsAt(1), subPathsAt(24), 'at least 24');
  assert.strictEqual(subPathsAt(51), subPathsAt(52), 'kept even');
  console.log('golden: density kept even, between 24 and 180');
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
  checkUndoneRedraw(hostSource.readHostSource());
  checkScrubHistory(hostSource.readHostSource());
  checkGuides(hostSource.readHostSource());
  checkGuideEdits(hostSource.readHostSource());
  checkLiveFold(hostSource.readHostSource());
  checkDensity(hostSource.readHostSource());
}

main();
