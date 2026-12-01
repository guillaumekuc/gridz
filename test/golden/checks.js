// Golden checks of a host (CEP or UXP, hosts.js): given the recorded output
// of the original hostScript.jsx, the host must draw the same grids, after a
// panel update, a Grab and a Perspective Match. Also checks the draft grid
// drawn while scrubbing: fewer rays, same handles, and the next update draws
// the full grid again.
const fileSystem = require('fs');
const path = require('path');
const assert = require('assert');
const scenarios = require('./scenarios.js');
const hostCalls = require('./hostCalls.js');
const userPaths = require('./userPaths.js');

const expectedFile = path.join(__dirname, 'expected.json');
const runners = { grid: runGrid, grab: runGrab, match: runMatch };

async function drawGrid(scenario, host) {
  await host.run(hostCalls.setRayCount(scenario.rayCount));
  await host.run(hostCalls.receiveVars(scenario.vars));
  await host.run(hostCalls.drawGrid);
}

async function runGrid(scenario, host) {
  await drawGrid(scenario, host);
  await host.run(hostCalls.fetchFromPath);
}

async function runGrab(scenario, host) {
  await drawGrid(scenario, host);
  await host.run(hostCalls.grabInit);
  userPaths.moveGrabHandles(host.app, scenario.move);
  await host.run(hostCalls.receiveVars(scenario.vars));
  await host.run(hostCalls.grab);
}

async function runMatch(scenario, host) {
  await drawGrid(scenario, host);
  userPaths.addMatchPaths(host.app, scenario.input);
  await host.run(hostCalls.perspectiveMatch);
}

async function runScenario(scenario, createHost) {
  const host = createHost(scenario.canvas);
  await runners[scenario.kind](scenario, host);

  return JSON.parse(JSON.stringify(host.recorded));
}

async function runAll(createHost) {
  const results = [];
  for (const scenario of scenarios.buildScenarios()) {
    results.push(await runScenario(scenario, createHost));
  }

  return results;
}

async function draftThenUpdate(scenario, createHost) {
  const host = createHost(scenario.canvas);
  await drawGrid(scenario, host);
  await host.run(hostCalls.draft);
  await host.run(hostCalls.update);

  return JSON.parse(JSON.stringify(host.recorded.paths));
}

// Scrubbing before the first Generate draws nothing.
async function checkNoDraftWithoutGrid(scenario, createHost) {
  const host = createHost(scenario.canvas);
  await host.run(hostCalls.receiveVars(scenario.vars));
  await host.run(hostCalls.draft);
  assert.deepStrictEqual(host.recorded.paths, []);
}

const HANDLE_COUNT = 4;

async function checkDrafts(expected, createHost) {
  const gridScenarios = scenarios
    .buildScenarios()
    .filter((scenario) => scenario.kind === 'grid');
  for (const [index, scenario] of gridScenarios.entries()) {
    const [full, draft, fullAgain] = await draftThenUpdate(scenario, createHost);
    const handles = (grid) => grid.subPaths.slice(0, HANDLE_COUNT);
    assert.deepStrictEqual(full, expected[index].paths[0]);
    assert.deepStrictEqual(handles(draft), handles(full));
    assert.ok(draft.subPaths.length <= full.subPaths.length);
    assert.deepStrictEqual(fullAgain, full);
  }
  await checkNoDraftWithoutGrid(gridScenarios[0], createHost);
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
async function checkReframe(createHost) {
  const scenario = scenarios.buildScenarios()[10];
  const host = createHost(scenario.canvas);
  const app = host.app;
  const rotations = [scenario.vars.rxDeg, scenario.vars.ryDeg, scenario.vars.rzDeg];
  await drawGrid(scenario, host);
  assert.ok(gridCoordinates(app).every(Number.isFinite), 'no infinite or NaN coordinate in the grid path');
  const group = host.addGroup('Perspective [0, 0, 60, v]');
  assert.strictEqual(await host.run("Gridz.reframe('history')"), '');
  assert.strictEqual(await host.run("Gridz.reframe('imageSize')"), '',
    'a resolution-only Image Size (same pixels) is not followed');
  userPaths.cropDocument(app, { left: 300, top: 200, width: 1200, height: 700 });
  assert.ok(gridCoordinates(app).every(Number.isFinite), 'the crop keeps every coordinate finite');
  const values = (await host.run("Gridz.reframe('crop', 0)")).split(',');
  const radius = 540 / Math.tan(Math.PI / 6);
  const fovDegrees = Math.round((2 * Math.atan(350 / radius) * 180) / Math.PI);
  assert.deepStrictEqual(values.slice(0, 3).map(Number), [660, 340, fovDegrees]);
  assert.deepStrictEqual(values.slice(3, 6).map(Number), rotations);
  assert.strictEqual(group.name, `Perspective [10, 3, ${fovDegrees}, v]`);
  assert.deepStrictEqual([...gridHandles(app)[0]], [660, 340]);
  assert.ok(!gridHandles(app).flat().some(Number.isNaN), 'the grid is redrawn on the cropped canvas');
  assert.strictEqual(await host.run("Gridz.reframe('history')"), '');

  userPaths.rotateDocumentClockwise(app);
  const turned = (await host.run("Gridz.reframe('rotate', 90)")).split(',');
  const turnedFov = Math.round((2 * Math.atan(600 / radius) * 180) / Math.PI);
  assert.deepStrictEqual(turned.slice(0, 6).map(Number), [360, 660, turnedFov, 0, 0, 90]);
  assert.strictEqual(group.name, `Perspective [3, -10, ${turnedFov}, v]`);
  console.log('golden: crop and rotation followed (rotations kept, grid redrawn, printed group)');
}

// An undone redraw: Photoshop brings the previous grid path back, the
// canvas unchanged. A history select reads it back, so the panel gets the
// previous values; once read, the same path answers ''.
async function checkUndoneRedraw(createHost) {
  const scenario = scenarios.buildScenarios()[0];
  const host = createHost(scenario.canvas);
  const app = host.app;
  await drawGrid(scenario, host);
  const { cvx, cvy, fovDeg, rxDeg, ryDeg, rzDeg } = scenario.vars;
  const previousGrid = app.activeDocument.pathItems.getByName(GRID_PATH).subPathItems;
  const turned = { ...scenario.vars, ryDeg: scenario.vars.ryDeg + 20,
    ryRad: scenario.vars.ryRad + (20 * Math.PI) / 180, cvx: scenario.vars.cvx + 50 };
  await host.run(hostCalls.receiveVars(turned));
  await host.run(hostCalls.update);
  assert.strictEqual(await host.run("Gridz.reframe('history')"), '',
    'the redraw itself (path = panel values) sends nothing');
  app.activeDocument.pathItems.getByName(GRID_PATH).subPathItems = previousGrid;
  const undone = (await host.run("Gridz.reframe('history')")).split(',').slice(0, 6).map(Number);
  assert.deepStrictEqual(undone.map(Math.round), [cvx, cvy, fovDeg, rxDeg, ryDeg, rzDeg].map(Math.round),
    'undo: the previous values come back');
  assert.strictEqual(await host.run("Gridz.reframe('history')"), '');
  console.log('golden: an undone redraw brings its values back');
}

// Previews and commits: a scrub (drafts, then the update at release) leaves
// one "Gridz: redraw" step; a step of the user's in between is never reverted.
async function checkScrubHistory(createHost) {
  const scenario = scenarios.buildScenarios()[0];
  const host = createHost(scenario.canvas);
  const app = host.app;
  await drawGrid(scenario, host);
  const history = host.addHistory();
  for (const call of ['draft', 'draft', 'draft', 'update']) {
    await host.run(hostCalls[call]);
  }
  assert.deepStrictEqual(history(), ['Open', 'Gridz: redraw']);
  await host.run(hostCalls.update);
  assert.deepStrictEqual(history(), ['Open', 'Gridz: redraw', 'Gridz: redraw'], 'a commit never replaces a commit');
  await host.run(hostCalls.draft);
  host.addUserStep('Brush Tool');
  await host.run(hostCalls.update);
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
async function checkGuides(createHost) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'match');
  const expectedByCount = {
    3: [400, 600, 60, 60, 30, 15],
    2: [400, 600, 60, 60, 30, 15],
    1: [400, 600, 60, 60, 30, 15],
  };
  const modeByCount = { 3: 'orthocenter', 2: 'canvas', 1: 'canvas' };
  for (const count of [3, 2, 1]) {
    const host = createHost(scenario.canvas);
    const app = host.app;
    await drawGrid(scenario, host);
    const history = host.addHistory();
    await host.run(`Gridz.showGuides(${count}, '${modeByCount[count]}')`);
    assert.strictEqual(guidesOf(app, count).subPathItems.length, 2 * count);
    assert.ok(guidesOnGrid(app, count), `${count} VP: each guide lies on a grid ray`);
    const live = () => host.run(`Gridz.matchPreview('${modeByCount[count]}')`);
    const first = matchAnswer(await live());
    assert.deepStrictEqual(first.states, Array(count).fill('ok'), `${count} VP: every pair valid`);
    assert.deepStrictEqual(first.camera.slice(0, 6).map(Number), expectedByCount[count],
      `${count} VP: the seeded guides give the grid back`);
    assert.ok(hasPath(app, 'preview [Gridz]'), 'the preview is a path of its own');
    assert.strictEqual(guidesOf(app, count).subPathItems.length, 2 * count, 'the guides path holds the guides only');
    assert.strictEqual(await live(), '', 'no preview while the guides stay');
    const end = guidesOf(app, count).subPathItems[0].pathPoints[1];
    end.anchor = [end.anchor[0] + 6, end.anchor[1] - 9];
    assert.notStrictEqual(await live(), '', 'a moved guide is previewed');
    await host.run(`Gridz.perspectiveMatch('${modeByCount[count]}')`);
    if (history) {
      assert.deepStrictEqual(history(), ['Open', 'Gridz: guides', 'Gridz: match'], `${count} VP history`);
    }
    assert.strictEqual(guidesOf(app, count).subPathItems.length, 2 * count, 'Match keeps the guide lines');
    assert.ok(!hasPath(app, 'preview [Gridz]'), 'Match deletes the preview');
    assert.ok(!host.recorded.events.some((event) => event.type === 'alert'), `${count} VP: no alert`);
  }
  console.log('golden: guides seeded, previewed and matched with 3, 2 and 1 vanishing points');
}

// The count changed: the pairs there are kept (VP 1 first), missing ones
// seeded. Reset seeds one pair again. Parallel lines mark their VP; 3 VPs
// solve at the orthocentre whatever the mode; Manual (1 or 2 VPs) adds a
// center point to the guides. Cancel deletes the guides and the preview.
async function checkGuideEdits(createHost) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'match');
  const host = createHost(scenario.canvas);
  const app = host.app;
  const run = (code) => host.run(code);
  const anchors = (count) => guidesOf(app, count).subPathItems
    .map((subPath) => subPath.pathPoints.map((point) => [...point.anchor]));
  await drawGrid(scenario, host);
  await run("Gridz.showGuides(3, 'orthocenter')");
  const three = anchors(3);
  await run("Gridz.showGuides(2, 'canvas')");
  assert.ok(!hasPath(app, 'guides 3VP [Gridz]'));
  assert.deepStrictEqual(anchors(2), three.slice(0, 4), '3 to 2 keeps VP 1 and VP 2');
  await run("Gridz.showGuides(3, 'orthocenter')");
  assert.deepStrictEqual(anchors(3).slice(0, 4), three.slice(0, 4), '2 to 3 keeps them and seeds VP 3');

  const moved = guidesOf(app, 3).subPathItems[2].pathPoints[1];
  moved.anchor = [moved.anchor[0] + 40, moved.anchor[1] + 40];
  await run('Gridz.resetGuide(1)');
  assert.deepStrictEqual(anchors(3), three, 'reset seeds VP 2 again, the others kept');

  const second = guidesOf(app, 3).subPathItems[3];
  const [start, stop] = guidesOf(app, 3).subPathItems[2].pathPoints.map((point) => point.anchor);
  second.pathPoints[0].anchor = [start[0], start[1] + 50];
  second.pathPoints[1].anchor = [stop[0], stop[1] + 50];
  const parallel = matchAnswer(await run("Gridz.matchPreview('orthocenter')"));
  assert.deepStrictEqual(parallel.states, ['ok', 'parallel', 'ok']);
  assert.strictEqual(parallel.message.indexOf('Right: '), 0);
  assert.deepStrictEqual(parallel.camera, []);
  await run('Gridz.resetGuide(1)');
  const threeAnswer = matchAnswer(await run("Gridz.matchPreview('canvas')"));
  assert.deepStrictEqual(threeAnswer.states, ['ok', 'ok', 'ok'], '3 VPs always solve at the orthocentre');
  assert.strictEqual(threeAnswer.camera.length, 9);
  await run("Gridz.setMatchCenter('manual')");
  assert.strictEqual(guidesOf(app, 3).subPathItems.length, 6, 'no center point with 3 VPs');

  // Manual with 2 VPs: a one-point sub path after the pairs, read as the
  // center of vision; another choice removes it, Match keeps it.
  await run("Gridz.showGuides(2, 'canvas')");
  await run("Gridz.setMatchCenter('manual')");
  const pointPath = () => guidesOf(app, 2).subPathItems[4];
  assert.strictEqual(guidesOf(app, 2).subPathItems.length, 5, 'Manual adds the center point');
  assert.strictEqual(pointPath().pathPoints.length, 1);
  const canvas = scenario.canvas;
  pointPath().pathPoints[0].anchor = [canvas.width / 2 + 30, canvas.height / 2 - 20];
  const manual = matchAnswer(await run("Gridz.matchPreview('manual')"));
  assert.deepStrictEqual(manual.states, ['ok', 'ok']);
  assert.deepStrictEqual(manual.camera.slice(0, 2).map(Number),
    [Math.round(canvas.width / 2 + 30), Math.round(canvas.height / 2 - 20)], 'the point is the center of vision');
  await run("Gridz.setMatchCenter('canvas')");
  assert.strictEqual(guidesOf(app, 2).subPathItems.length, 4, 'Midpoint removes the center point');
  await run("Gridz.setMatchCenter('manual')");
  await run("Gridz.perspectiveMatch('manual')");
  assert.strictEqual(guidesOf(app, 2).subPathItems.length, 5, 'Match keeps the center point');

  await run('Gridz.cancelMatch()');
  assert.ok(!hasPath(app, 'guides 2VP [Gridz]') && !hasPath(app, 'preview [Gridz]'), 'Cancel deletes both paths');
  console.log('golden: count change keeps pairs, reset, invalid pairs, manual center point, cancel');
}

// Persp. Match open then Match: the previews and the user's guide drags
// since it opened fold into the one "Gridz: match" step. Another tool picked
// meanwhile drops the fold (a brush stroke may be there).
async function checkLiveFold(createHost) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'match');
  const host = createHost(scenario.canvas);
  const app = host.app;
  const run = (code) => host.run(code);
  await drawGrid(scenario, host);
  const history = host.addHistory();
  const dragGuide = (offset) => {
    const end = guidesOf(app, 3).subPathItems[0].pathPoints[1];
    end.anchor = [end.anchor[0] + offset, end.anchor[1] - offset];
    host.addUserStep('Drag Anchor');
  };
  await run("Gridz.showGuides(3, 'orthocenter')");
  await run('Gridz.liveStart()');
  await run("Gridz.matchPreview('orthocenter')");
  dragGuide(6);
  assert.notStrictEqual(await run("Gridz.matchPreview('orthocenter')"), '');
  dragGuide(4);
  assert.notStrictEqual(await run("Gridz.matchPreview('orthocenter')"), '');
  await run("Gridz.perspectiveMatch('orthocenter')");
  assert.deepStrictEqual(history(), ['Open', 'Gridz: guides', 'Gridz: match'], 'previews folded into Match');

  await run("Gridz.showGuides(3, 'orthocenter')");
  await run('Gridz.liveStart()');
  dragGuide(3);
  await run("Gridz.matchPreview('orthocenter')");
  await run("Gridz.selectTool('paintbrushTool')");
  assert.ok(matchAnswer(await run("Gridz.matchPreview('orthocenter')")).note, 'another tool drops the fold');
  host.addUserStep('Brush Tool');
  await run("Gridz.perspectiveMatch('orthocenter')");
  assert.deepStrictEqual(history(), ['Open', 'Gridz: guides', 'Gridz: match', 'Drag Anchor',
    'Gridz: match preview', 'Brush Tool', 'Gridz: match'], 'nothing folded over a brush stroke');
  console.log('golden: previews fold into Match, another tool drops the fold');
}

// Density: the ray count is kept even and between 32 and 192, whatever the
// panel sends; a denser grid has more sub paths, a capped one no more.
async function checkDensity(createHost) {
  const scenario = scenarios.buildScenarios().find((candidate) => candidate.kind === 'grid');
  const subPathsAt = async (rayCount) => {
    const host = createHost(scenario.canvas);
    await drawGrid({ ...scenario, rayCount }, host);

    return host.app.activeDocument.pathItems.getByName('Gridz').subPathItems.length;
  };
  assert.ok(await subPathsAt(100) > await subPathsAt(40), 'a denser grid has more rays');
  assert.strictEqual(await subPathsAt(5000), await subPathsAt(192), 'capped at 192');
  assert.strictEqual(await subPathsAt(1), await subPathsAt(32), 'at least 32');
  assert.strictEqual(await subPathsAt(51), await subPathsAt(52), 'kept even');
  console.log('golden: density kept even, between 32 and 192');
}

// History checks: only for a host with history steps (not Krita).
const HISTORY_CHECKS = [checkScrubHistory, checkLiveFold];

// Every check against one host (hosts.js). isRecording: rewrite expected.json
// from this host's answers instead (CEP only, when a change is intended).
async function runGolden(createHost, { isRecording = false } = {}) {
  const actual = await runAll(createHost);
  if (isRecording) {
    fileSystem.writeFileSync(expectedFile, JSON.stringify(actual));
    console.log(`golden: recorded ${actual.length} scenarios`);
    return;
  }

  const expected = JSON.parse(fileSystem.readFileSync(expectedFile, 'utf8'));
  assert.deepStrictEqual(actual, expected);
  console.log(`golden: ${actual.length} scenarios match`);
  await checkDrafts(expected, createHost);
  const hasHistory = createHost({ width: 1, height: 1 }).hasHistory !== false;
  for (const check of [checkReframe, checkUndoneRedraw, checkScrubHistory, checkGuides,
    checkGuideEdits, checkLiveFold, checkDensity]) {
    if (!hasHistory && HISTORY_CHECKS.includes(check)) {
      console.log(`golden: ${check.name} skipped (no history steps on this host)`);
      continue;
    }
    await check(createHost);
  }
}

module.exports = { runGolden };
