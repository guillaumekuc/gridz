// Live test of the Krita plugin: the host (gridz-krita/gridz) on real Krita
// documents in headless Krita (kritarunner, no window), at 72, 150 and 300
// dpi. The grid each grid scenario draws, read back from Krita, must be
// test/golden/expected.json's within READ_TOLERANCE, and give the same
// panel values; crop and rotation are followed like golden checkReframe;
// Persp. Match gives the grid back; Print adds faint layers in their group.
// KRITA_RUNNER: path to kritarunner (default: the Windows install).
const assert = require('assert');
const childProcess = require('child_process');
const fileSystem = require('fs');
const operatingSystem = require('os');
const path = require('path');
const scenarios = require('../golden/scenarios.js');

// Krita's toSvg writes 6 significant digits (in points): a read-back
// coordinate is within this fraction of its size, plus a floor.
const READ_TOLERANCE = { relative: 2e-5, floorPx: 1e-3 };
const DEFAULT_RUNNER = 'C:\\Program Files\\Krita (x64)\\bin\\kritarunner.com';
const STAGE_TIMEOUT_MS = { reframe: 60000, frames: 60000, turn: 40000, files: 60000, panel: 60000, matchPanel: 60000, matchHeight: 60000, rest: 120000 };
const STAGE_ATTEMPTS = { reframe: 5, frames: 2, turn: 5, files: 2, panel: 2, matchPanel: 2, matchHeight: 2, rest: 2 };
// All the Kritas starting at once: one of them sometimes never gets going.
const PARALLEL_STAGES = 3;
const rootFolder = path.join(__dirname, '..', '..');
const expected = JSON.parse(fileSystem.readFileSync(path.join(rootFolder, 'test', 'golden', 'expected.json'), 'utf8'));

function buildTask() {
  const all = scenarios.buildScenarios();
  const gridIndexes = all.map((scenario, index) => (scenario.kind === 'grid' ? index : -1))
    .filter((index) => index !== -1);

  return {
    gridIndexes,
    task: {
      grids: gridIndexes.map((index) => all[index]),
      reframe: all[10],
      match: all.find((scenario) => scenario.kind === 'match'),
    },
  };
}

// One kritarunner process on a stage of live.py; its result, or why not.
async function runStage(task, stage) {
  const folder = fileSystem.mkdtempSync(path.join(operatingSystem.tmpdir(), 'gridz-krita-'));
  const input = path.join(folder, 'in.json');
  const output = path.join(folder, 'out.json');
  fileSystem.writeFileSync(input, JSON.stringify(task));
  // kritarunner finds the module (live.py) in its working folder; Krita's
  // Python ignores PYTHONPATH, so the plugin folder goes in an env variable.
  const runner = childProcess.spawn(process.env.KRITA_RUNNER || DEFAULT_RUNNER, ['-s', 'live'], {
    cwd: __dirname,
    env: {
      ...process.env, GRIDZ_PLUGIN_DIR: path.join(rootFolder, 'gridz-krita'),
      GRIDZ_LIVE_IN: input, GRIDZ_LIVE_OUT: output, GRIDZ_LIVE_STAGE: stage,
    },
    stdio: process.env.GRIDZ_LIVE_VERBOSE ? 'inherit' : 'ignore',
    timeout: STAGE_TIMEOUT_MS[stage],
  });
  await new Promise((resolve) => {
    runner.on('error', resolve);
    runner.on('close', resolve);
  });
  if (!fileSystem.existsSync(output)) {
    return { failure: 'kritarunner wrote no result (crashed or not found)' };
  }
  const result = JSON.parse(fileSystem.readFileSync(output, 'utf8'));
  // Kept for a look after a failure (git-ignored).
  fileSystem.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fileSystem.copyFileSync(output, path.join(__dirname, 'out', `${stage}.json`));
  if (result.error) {
    throw new Error(result.error);
  }

  return result.stage === 'done' ? result : { failure: `Krita stopped during: ${result.stage} ${result.step || ''}` };
}

function reportRetries(stage, attempt, failures) {
  if (failures.length) {
    console.log(`krita: ${stage} passed on attempt ${attempt} (before: ${failures.join('; ')})`);
  }
}

// Headless Krita often hangs in rotateImage, with or without Gridz's redraw
// after the crop (checked 2026-12-01, Krita 5.3.2): the reframe stage is
// tried up to STAGE_ATTEMPTS times.
async function runKrita(task, stage) {
  const failures = [];
  for (let attempt = 1; attempt <= STAGE_ATTEMPTS[stage]; attempt++) {
    const result = await runStage(task, stage);
    if (!result.failure) {
      reportRetries(stage, attempt, failures);
      return result;
    }
    failures.push(result.failure);
  }

  throw new Error(`krita: ${stage}: ${failures.join('; ')}`);
}

function isNear(first, second) {
  return Math.abs(first - second) <= Math.max(READ_TOLERANCE.floorPx, READ_TOLERANCE.relative * Math.abs(first));
}

// expected: [x, y] or [x, y, handleX, handleY]; read: always four values.
function checkPoint(expectedPoint, readPoint, where) {
  const handle = expectedPoint.length > 2 ? expectedPoint.slice(2) : expectedPoint;
  const wanted = [...expectedPoint.slice(0, 2), ...handle];
  assert.ok(wanted.every((value, index) => isNear(value, readPoint[index])),
    `${where}: read ${JSON.stringify(readPoint)}, expected ${JSON.stringify(expectedPoint)}`);
}

// A ray grazing a canvas corner is a zero-length segment: Krita sometimes
// drops one that ends the path on load (nothing to draw). The host never
// reads rays back (only the handles and the guides), so both sides are
// compared without them.
function isZeroLength(points) {
  return points.length > 1 && points.every((point) => isNear(point[0], points[0][0]) && isNear(point[1], points[0][1]));
}

function withoutZeroLength(subPaths) {
  return subPaths.filter((points) => !isZeroLength(points));
}

// The grid's annotation holds its four handles; its rays are pixels on its
// paint layer: a ray's middle is painted, a pixel away from every ray left transparent
// (live.py ray_alphas).
const HANDLE_COUNT = 4;
const PAINTED_ALPHA = 64;

function checkRayPixels(read, drawn, index) {
  if (drawn.length === HANDLE_COUNT) {
    return;
  }

  assert.ok(read.rayPixels && read.rayPixels[0] >= PAINTED_ALPHA,
    `scenario ${index}: ray painted (alpha ${read.rayPixels && read.rayPixels[0]})`);
  assert.ok(read.rayPixels[1] === 0 || read.rayPixels[1] === null, `scenario ${index}: off the rays left transparent`);
}

// Panel values solved from handles read back through toSvg: numbers within
// READ_TOLERANCE, the rest equal.
function checkValues(read, wanted, where) {
  assert.ok(Array.isArray(read) && read.length === wanted.length, `${where}: ${JSON.stringify(read)}`);
  wanted.forEach((value, valueIndex) => {
    const isSame = typeof value === 'number' ? isNear(value, read[valueIndex]) : value === read[valueIndex];
    assert.ok(isSame, `${where}: read ${JSON.stringify(read)}, expected ${JSON.stringify(wanted)}`);
  });
}

function checkGrids(result, gridIndexes) {
  let worst = 0;
  result.grids.forEach((read, position) => {
    const index = gridIndexes[position];
    const allDrawn = withoutZeroLength(expected[index].paths[0].subPaths);
    checkRayPixels(read, allDrawn, index);
    const drawn = allDrawn.slice(0, HANDLE_COUNT);
    read.grid = withoutZeroLength(read.grid);
    assert.strictEqual(read.grid.length, drawn.length, `scenario ${index}: sub path count`);
    drawn.forEach((points, subPathIndex) => {
      assert.strictEqual(read.grid[subPathIndex].length, points.length, `scenario ${index}: points`);
      points.forEach((point, pointIndex) => {
        checkPoint(point, read.grid[subPathIndex][pointIndex], `scenario ${index} [${subPathIndex}][${pointIndex}]`);
        worst = Math.max(worst, Math.abs(point[0] - read.grid[subPathIndex][pointIndex][0]));
      });
    });
    const values = expected[index].events.filter((event) => event.type === 'varArray').map((event) => event.data);
    checkValues(read.varArray.slice(-1)[0], values.slice(-1)[0], `scenario ${index}: panel values read back`);
  });
  console.log(`krita: ${result.grids.length} grids drawn in Krita: handles match expected.json, rays painted ` +
    `(worst ${worst.toExponential(1)} px), values read back`);
}

// The same numbers as golden checkReframe.
function checkReframe(reframe) {
  const radius = 540 / Math.tan(Math.PI / 6);
  const fovDegrees = Math.round((2 * Math.atan(350 / radius) * 180) / Math.PI);
  const turnedFov = Math.round((2 * Math.atan(600 / radius) * 180) / Math.PI);
  assert.deepStrictEqual(reframe.cropChange, ['crop', 0]);
  // To 1e-3 px: the handles come back through toSvg's 6 significant digits.
  const numbers = (text, count) => text.split(',').slice(0, count).map((value) => Math.round(Number(value) * 1e3) / 1e3);
  assert.deepStrictEqual(numbers(reframe.crop, 3), [660, 340, fovDegrees]);
  assert.strictEqual(reframe.cropGroup, `Perspective [10, 3, ${fovDegrees}, v]`);
  assert.deepStrictEqual(reframe.rotateChange, ['rotate', 90]);
  assert.deepStrictEqual(numbers(reframe.rotate, 6), [360, 660, turnedFov, 0, 0, 90]);
  assert.strictEqual(reframe.rotateGroup, `Perspective [3, -10, ${turnedFov}, v]`);
  console.log('krita: crop and 90° rotation followed (Krita moved the grid, values and group follow)');
}

function names(layers) {
  return layers.map(([name]) => name);
}

function assertSameLists(wanted, read, where) {
  assert.strictEqual(read && read.length, wanted.length, where);
  wanted.forEach((points, index) => points.forEach((point, pointIndex) =>
    checkPoint(point, read[index][pointIndex], `${where} [${index}][${pointIndex}]`)));
}

// The center of vision (px) after each change; the guides, hidden, moved
// with the image.
function checkFrames(frames) {
  const center = (step) => frames[step].camera.split(',').slice(0, 2).map((value) => Math.round(Number(value) * 1e3) / 1e3);
  const changes = { cut: 'crop', cropped: 'crop', grown: 'crop', moved: 'crop', halved: 'imageSize' };
  Object.entries(changes).forEach(([step, kind]) => assert.deepStrictEqual(frames[step].change, [kind, 0], step));
  assert.deepStrictEqual(['cut', 'cropped', 'grown', 'moved', 'halved'].map(center),
    [[400, 600], [400, 600], [400, 600], [460, 640], [230, 320]]);
  const moved = (points, scale, shiftX, shiftY) => points.map((list) => list.map((point) =>
    point.map((value, index) => value * scale + (index % 2 ? shiftY : shiftX))));
  assertSameLists(frames.guides[0], frames.guides[3], 'guides after canvas changes');
  assertSameLists(moved(frames.guides[0], 1, 60, 40), frames.guides[4], 'guides after a move');
  assertSameLists(moved(frames.guides[0], 0.5, 30, 20), frames.guides[5], 'guides after an image resize');
  assert.deepStrictEqual(names(frames.layers), ['Background', 'Gridz']);
  console.log('krita: canvas cut, grown and moved, image halved: told apart and followed, stored guides too');
}

function checkTurn(turn) {
  assert.deepStrictEqual(turn.change, ['rotate', 30]);
  const [centerX, centerY, , , , rotationZ] = turn.camera.split(',').map(Number);
  assert.ok(Math.abs(centerX - turn.canvas[0] / 2) <= 1 && Math.abs(centerY - turn.canvas[1] / 2) <= 1, `center ${centerX}, ${centerY}`);
  assert.strictEqual(rotationZ, 45, '15° + 30°');
  console.log('krita: 30° rotation followed');
}

function checkFiles(files) {
  assert.deepStrictEqual(files.reopened, files.drawn, 'saved and reopened: the same values');
  assert.deepStrictEqual(names(files.reopenedLayers), ['Background', 'Gridz']);
  assert.deepStrictEqual(names(files.redrawnLayers), ['Background', 'Gridz'], 'redrawn after reopening');
  assert.deepStrictEqual(names(files.oldLayers).sort(), ['Background', 'Gridz']);
  assert.strictEqual(files.oldLayers.find(([name]) => name === 'Gridz')[2].length, 3, 'the old group');
  assertSameLists(files.drawn, files.oldGrid, 'old file read');
  assert.deepStrictEqual(files.convertedLayers.map(([name, type]) => [name, type]),
    [['Background', 'paintlayer'], ['Gridz', 'paintlayer']], 'old file redrawn: one layer');
  assertSameLists(files.convertedGuides[0], files.convertedGuides[1], 'old guides kept');
  console.log('krita: saved and reopened; a file with the old layers read, then one layer');
}

function checkMatchAndPrint(match) {
  const [states, message, camera] = match.match.split('|');
  assert.strictEqual(match.guides.length, 6, 'three guide pairs');
  assert.strictEqual(states, 'ok,ok,ok', message);
  assert.deepStrictEqual(camera.split(',').slice(0, 6).map(Number), [400, 600, 60, 60, 30, 15]);
  const groups = match.layers.filter(([name, type]) => type === 'grouplayer' && name.startsWith('Gridz ['));
  assert.strictEqual(groups.length, 1, 'one printed group');
  assert.deepStrictEqual(groups[0][2], ['Grid #0 [60, 30, 15]', 'Grid #1 [60, 30, 15]']);
  // 30 %, as Krita stores it (0–255, rounded through its percent).
  assert.ok(match.printedOpacity.length === 2 &&
    match.printedOpacity.every((opacity) => Math.abs(opacity - 255 * 0.3) <= 1.5), `opacity ${match.printedOpacity}`);
  assert.deepStrictEqual(names(match.layers), ['Background', 'Gridz [0, 0, 60, v, 0]', 'Gridz'],
    'one live layer, on top, once Match is done');
  assert.strictEqual(match.layers[2][1], 'paintlayer');
  assertSameLists(match.guides, match.guidesKept, 'guides kept for next time');
  assert.ok(match.previewPainted, 'Match preview painted');
  assert.deepStrictEqual(match.printedKinds, [['paintlayer', true], ['paintlayer', true]], 'printed pixels, locked');
  assert.strictEqual(match.afterDelete, false);
  assert.deepStrictEqual(names(match.afterDeleteLayers), ['Background', 'Gridz [0, 0, 60, v, 0]'], 'Delete');
  console.log('krita: Persp. Match gives the grid back, Print numbers its layers in one group, Delete');
}

// Qt::CursorShape: SizeHorCursor, IBeamCursor, ArrowCursor.
const CURSOR = { drag: 6, type: 4, locked: 0 };

// The docker driven like a user (live.py run_panel), on the match scenario's
// 800 x 1200 canvas.
function checkPanel(panel) {
  assert.deepStrictEqual(panel.defaults, ['0 %', '0 %', '90°', '12 mm', '0°', '64']);
  assert.deepStrictEqual(panel.signs, ['+25 %', '+30 %', '-25 %', '0 %', '+100 %', '0 %', '40 %', '0 %',
    '+20°', '-20°', '0°', '+35°', '0°', '+8°', '0°'], 'center of vision and rotations: + above 0, no sign on 0');
  assert.deepStrictEqual(panel.fields.gaps, [0, 0, 0, 0], 'grouped fields touch');
  assert.strictEqual(panel.fields.scrubbed, '+15°', 'dragged 15 px');
  const { drag, type, locked } = CURSOR;
  assert.deepStrictEqual(panel.fields.cursors, [drag, drag, drag, type, drag, locked], 'cursor: drag until typing');
  checkGrab(panel.grab);
  assert.deepStrictEqual(panel.spacing.aroundGrab, [[12, 12], [12, 12], [12, 12]],
    'Drag grab packed between the values and Persp. Match, whatever the height');
  checkBar(panel.spacing);
  checkRoom(panel.room);
  checkFieldGaps(panel.fieldGaps);
  assert.deepStrictEqual(panel.afterGenerate, [true, true, true], 'Generate draws the grid, its buttons shown');
  assert.deepStrictEqual(panel.typed, ['+11°', '+30°'], '0.2 rad read as 11°');
  assert.deepStrictEqual(panel.readBack, [[400, 600, 90, 11, 30, 12, 'h', 1200, 800]], 'typed and rolled values drawn');
  assert.deepStrictEqual(panel.printed, ['Background', 'Gridz [0, 0, 90, h, 0]', 'Gridz']);
  assert.deepStrictEqual(panel.shownAgain, [false, true], 'Print hides the grid, the button shows it again');
  assert.ok(panel.guides, 'Persp. Match opens on its guides');
  assert.deepStrictEqual(panel.matchLayers, [['Gridz', false], ['preview [Gridz]', true], ['guides 3VP [Gridz]', true]],
    'guides shown over their preview, the grid hidden');
  assert.deepStrictEqual(panel.vpStates, ['✓', '✓', '✓']);
  assert.deepStrictEqual(panel.afterMatch, [false, true, ['+11°', '+30°', '+12°']], 'Match gives the grid back, its controls gone');
  assert.deepStrictEqual(panel.afterCrop.slice(1), [{ width: 600, height: 1100 }, '0 %', '0 %'], 'crop followed');
  checkCurvedPanel(panel);
  assert.deepStrictEqual(panel.afterDelete, [false, false, '0°'], 'Delete, defaults back');
  console.log('krita: docker panel: Generate, typed and dragged values, Print, Show, Persp. Match, crop, Delete');
}

// live.py check_room: smallest docker, a usual one, a tall one.
const GRAB_SIZE = { min: 72, max: 120 };
const PANEL_MARGIN = 8;
// The margin Krita gives a docker (live.py dock_like_krita): all that is left around the bottom bar.
const DOCKED_MARGIN = 1;

function checkBar(spacing) {
  const [left, right] = spacing.barSides;
  assert.deepStrictEqual(spacing.barGaps, [6, 6], 'bottom bar: its three buttons together');
  assert.ok(Math.abs(left - right) <= 1, `bottom bar: centred (${left} px left, ${right} px right)`);
  assert.deepStrictEqual(spacing.barEdges, [DOCKED_MARGIN, DOCKED_MARGIN, DOCKED_MARGIN], 'bottom bar: edge to edge');
  assert.ok(spacing.isFlat, 'bottom bar: flat buttons');
  const [[darkPanel, darkBar], [lightPanel, lightBar]] = spacing.backgrounds;
  assert.ok(darkBar > darkPanel && darkBar - darkPanel <= 8, `bar a little lighter in a dark theme: ${darkPanel}, ${darkBar}`);
  assert.ok(lightBar < lightPanel && lightPanel - lightBar <= 8, `bar a little darker in a light one: ${lightPanel}, ${lightBar}`);
}

function checkRoom(room) {
  const [smallest, usual, tall] = room.sizes;
  assert.deepStrictEqual(smallest, [GRAB_SIZE.min, DOCKED_MARGIN], 'smallest docker');
  assert.ok(usual[0] > GRAB_SIZE.min && usual[0] <= GRAB_SIZE.max, `Drag grab grows: ${usual[0]} px`);
  assert.strictEqual(tall[0], GRAB_SIZE.max, 'Drag grab stops growing');
  assert.deepStrictEqual([usual[1], tall[1]], [DOCKED_MARGIN, DOCKED_MARGIN], 'bar at the bottom');
  assert.ok(room.besideFields <= 60, `only the padlocks beside the fields: ${room.besideFields} px`);
}

// live.py check_field_gaps: above the first field as between separate fields.
function checkFieldGaps(sizes) {
  sizes.forEach((gaps) => {
    assert.deepStrictEqual(gaps, gaps.map(() => PANEL_MARGIN), 'same room above the first field as between fields');
  });
}

// [ring, button] of the Drag grab, in live.py check_grab's order.
function checkGrab(grab) {
  assert.ok(grab.isTracking, 'Drag grab sees the mouse with no button pressed');
  assert.deepStrictEqual(grab.states, [
    ['idle', 'idle'], ['idle', 'hover'], ['hover', 'idle'], ['pressed', 'idle'], ['hover', 'idle'],
    ['idle', 'idle'], ['idle', 'idle'],
  ], 'Drag grab: idle, over the button, over the ring, ring pressed, released, left, ring locked');
  const [idle, hovered, pressed] = grab.ringAlphas;
  assert.ok(idle < hovered && hovered < pressed, `Drag grab ring opacity ${grab.ringAlphas}`);
}

// Curvature 60 % (k = 0.4) and a 220° field of view typed on the 600 px
// wide canvas, read back from the curved grid; Persp. Match says it works at
// 0 %, Cancel keeps the curve; a crop to 500 px keeps R, the field of view
// follows (docs/05).
function checkCurvedPanel(panel) {
  const curveK = 0.4;
  const radius = 300 / (Math.tan((curveK * 220 * Math.PI) / 360) / curveK);
  const croppedFov = Math.round((2 * Math.atan(curveK * 250 / radius) / curveK) * 180 / Math.PI);
  const film = (2 * 300 * Math.hypot(36, 24)) / Math.hypot(600, 1100);
  const focal = Math.round(film / (2 * (Math.tan((curveK * 220 * Math.PI) / 360) / curveK)));
  assert.deepStrictEqual(panel.curvedFields.slice(1), [`${focal} mm`, '60 %', 359], 'focal length through g_k, FoV up to 359°');
  assert.strictEqual(panel.curvedFields[0], '220°');
  const values = panel.curvedReadBack[panel.curvedReadBack.length - 1];
  assert.ok(Math.abs(values[2] - 220) < 1e-6 && values[9] === 60, `curved read back ${JSON.stringify(values)}`);
  assert.deepStrictEqual(panel.curvedLayers, [true, true, 6], 'curved grid: pixels, handles and lens');
  assert.deepStrictEqual(panel.closedLayers, ['Background', 'Gridz [0, 0, 74, h, 0]', 'Gridz'], 'closed: no guides layer');
  assert.strictEqual(panel.straightened, '0 %', 'Validate makes a curved grid straight');
  assert.ok(panel.reopenedGuides, 'opened again: the guides back');
  assert.ok(panel.curvedNote.startsWith('Curved grid:'), `Match note: ${panel.curvedNote}`);
  assert.deepStrictEqual(panel.afterCancel, ['220°', '60 %'], 'Cancel keeps the curved grid');
  assert.deepStrictEqual(panel.curvedCrop, [{ width: 500, height: 1100 }, `${croppedFov}°`, '60 %'], 'curved crop followed');
  console.log('krita: docker curvature: 220° at 60 %, read back, Match note, Cancel, crop');
}

const SOLVED_BY_ONE = ['curvature', 'cvx', 'cvy', 'rx', 'ry'];
const SOLVED_BY_THREE = ['curvature', 'cvx', 'cvy', 'fLength', 'fov', 'rx', 'ry', 'rz'];
const AT_REST = [[false, false, true, false], []];
// A bent match is this many degrees off at least, to be worth a reset.
const BENT_DEGREES = 5;

// Persp. Match as a mode of the panel (live.py run_match_panel).
function checkMatchPanel(panel) {
  const opened = [true, true, false, true];
  assert.deepStrictEqual(panel.rest, AT_REST, 'closed: grid controls, every field open');
  assert.deepStrictEqual(panel.open, [opened, SOLVED_BY_THREE], 'open: match controls, solved values read-only');
  assert.notDeepStrictEqual(panel.bent[0], panel.solved, 'the values follow the guides');
  assert.ok(Math.abs(parseFloat(panel.bent[0].ry) - parseFloat(panel.solved.ry)) >= BENT_DEGREES, 'guides bent far enough');
  assert.ok(panel.bent[1], 'the bent guides solve: the case a reset has to leave');
  const [seeded, reset, resetValues, isValid] = panel.resetAll;
  assertSameLists(seeded, reset, 'Reset guides after a bad match');
  assert.deepStrictEqual([resetValues, isValid], [panel.solved, true], 'Reset guides: the values of the opening');
  assertSameLists(seeded, panel.resetEach, 'each pair reset after a bad match');
  assert.deepStrictEqual(panel.lost, ['No guides left: Reset guides draws them again.', false], 'guides layer deleted');
  assertSameLists(seeded, panel.found[0], 'guides back after their layer was deleted');
  assert.ok(panel.found[1], 'and valid');
  assert.deepStrictEqual(panel.layout, [true, true, true, true], 'match button under the Drag grab, solved rows locked, axis button in its field');
  assert.deepStrictEqual(panel.layoutAfter, [true, true], 'after Validate: padlocks open again, axis button in its field');
  assert.deepStrictEqual(panel.ownLocks, [['curvature', 'cvx', 'cvy', 'density', 'fov', 'rx', 'ry', 'rz'], ['cvy', 'density']],
    'the locks of the user back after a match');
  const [atOpening, scrubbed, typed] = panel.density;
  assert.ok(typed < atOpening && atOpening < scrubbed, `Subdivisions 64, 128, 32: preview pixels ${panel.density}`);
  assert.deepStrictEqual(panel.densityKept, ['32', false], 'Subdivisions typed while matching: kept, no grid drawn');
  assert.deepStrictEqual(panel.cancelled, [panel.typed, AT_REST, null, false, ['Background']],
    'Cancel without a grid: typed values back, nothing drawn, no guides kept');
  assert.deepStrictEqual(panel.one, [opened, SOLVED_BY_ONE], '1 VP: lens and roll editable');
  assert.deepStrictEqual(panel.oneTyped, ['50 mm', '+8°'], '1 VP: typed values kept');
  assert.deepStrictEqual(panel.oneReset, ['50 mm', '+8°'], '1 VP: kept through a pair reset');
  assert.deepStrictEqual(panel.shortcuts, ['Background', 'preview [Gridz]', 'guides 1VP [Gridz]'],
    'Show and Print shortcuts wait while matching');
  const [matched, state, guides] = panel.oneMatched;
  assert.deepStrictEqual([matched[5], state, guides], [8, AT_REST, 'guides 1VP [Gridz]'], '1 VP matched with the typed roll');
  assert.deepStrictEqual(panel.cancelledAgain, [true, true, true, true, 1, true, false],
    'Cancel with a grid: values, guides, grid, count and visibility as before');
  console.log('krita: Persp. Match in one panel: read-only values, resets after a bad match, 1 VP, Cancel');
}

// The docker's height through Persp. Match (live.py run_match_height): each
// step lists the docks, Gridz second.
function checkMatchHeight(result) {
  Object.entries(result).forEach(([way, [before, open, after]]) => {
    assert.ok(open[1] > before[1], `${way}: the docker grows for the match controls: ${before[1]}, ${open[1]} px`);
    assert.deepStrictEqual(after, before, `${way}: every dock back to its height`);
  });
  console.log('krita: docker back to its height after Persp. Match, docked and floating');
}

// GRIDZ_LIVE_STAGES: some stages only ("frames,files"). They share nothing:
// each one is its own Krita.
async function main() {
  const { gridIndexes, task } = buildTask();
  const checks = {
    reframe: (result) => checkReframe(result.reframe),
    frames: (result) => checkFrames(result.frames),
    turn: (result) => checkTurn(result.turn),
    files: (result) => checkFiles(result.files),
    panel: (result) => checkPanel(result.panel),
    matchPanel: (result) => checkMatchPanel(result.matchPanel),
    matchHeight: (result) => checkMatchHeight(result.matchHeight),
    rest(result) {
      checkMatchAndPrint(result.match);
      checkGrids(result, gridIndexes);
    },
  };
  const stages = process.env.GRIDZ_LIVE_STAGES ? process.env.GRIDZ_LIVE_STAGES.split(',') : Object.keys(checks);
  const waiting = [...stages];
  async function work() {
    while (waiting.length) {
      const stage = waiting.shift();
      try {
        checks[stage](await runKrita(task, stage));
      } catch (error) {
        console.error(error);
        process.exitCode = 1;
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL_STAGES }, work));
}

main();
