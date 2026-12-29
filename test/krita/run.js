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
const STAGE_TIMEOUT_MS = { reframe: 60000, panel: 120000, rest: 600000 };
const STAGE_ATTEMPTS = { reframe: 5, panel: 1, rest: 1 };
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
function runStage(task, stage) {
  const folder = fileSystem.mkdtempSync(path.join(operatingSystem.tmpdir(), 'gridz-krita-'));
  const input = path.join(folder, 'in.json');
  const output = path.join(folder, 'out.json');
  fileSystem.writeFileSync(input, JSON.stringify(task));
  // kritarunner finds the module (live.py) in its working folder; Krita's
  // Python ignores PYTHONPATH, so the plugin folder goes in an env variable.
  childProcess.spawnSync(process.env.KRITA_RUNNER || DEFAULT_RUNNER, ['-s', 'live'], {
    cwd: __dirname,
    env: {
      ...process.env, GRIDZ_PLUGIN_DIR: path.join(rootFolder, 'gridz-krita'),
      GRIDZ_LIVE_IN: input, GRIDZ_LIVE_OUT: output, GRIDZ_LIVE_STAGE: stage,
    },
    stdio: process.env.GRIDZ_LIVE_VERBOSE ? 'inherit' : 'ignore',
    timeout: STAGE_TIMEOUT_MS[stage],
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
function runKrita(task, stage) {
  const failures = [];
  for (let attempt = 1; attempt <= STAGE_ATTEMPTS[stage]; attempt++) {
    const result = runStage(task, stage);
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

// The grid's vector layer holds its four handles; its rays are pixels on a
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

function checkMatchAndPrint(match) {
  const [states, message, camera] = match.match.split('|');
  assert.strictEqual(match.guides.length, 6, 'three guide pairs');
  assert.strictEqual(states, 'ok,ok,ok', message);
  assert.deepStrictEqual(camera.split(',').slice(0, 6).map(Number), [400, 600, 60, 60, 30, 15]);
  const groups = match.layers.filter(([name, type]) => type === 'grouplayer' && name.startsWith('Perspective'));
  assert.strictEqual(groups.length, 1, 'one Perspective group');
  assert.deepStrictEqual(groups[0][2], ['Gridz 0 [60,30,15]', 'Gridz 1 [60,30,15]']);
  // 30 %, as Krita stores it (0–255, rounded through its percent).
  assert.ok(match.printedOpacity.length === 2 &&
    match.printedOpacity.every((opacity) => Math.abs(opacity - 255 * 0.3) <= 1.5), `opacity ${match.printedOpacity}`);
  const top = match.layers[match.layers.length - 1];
  assert.deepStrictEqual(top.slice(0, 2), ['Gridz', 'grouplayer'], 'the Gridz group on top');
  assert.ok(top[2].includes('Gridz') && top[2].includes('guides 3VP [Gridz]'), 'grid and guides layers in it');
  assert.ok(match.previewPainted, 'Match preview painted');
  assert.deepStrictEqual(match.printedKinds, [['paintlayer', true], ['paintlayer', true]], 'printed pixels, locked');
  assert.ok(top[2].includes('Gridz grid'), 'grid pixels in the Gridz group');
  assert.strictEqual(match.afterDelete, false);
  assert.ok(!match.afterDeleteLayers.includes('Gridz grid') && !match.afterDeleteLayers.includes('Gridz'),
    `Delete leaves no grid layer: ${match.afterDeleteLayers}`);
  console.log('krita: Persp. Match gives the grid back, Print numbers its layers in one group, Delete');
}

// Qt::CursorShape: SizeHorCursor, IBeamCursor, ArrowCursor.
const CURSOR = { drag: 6, type: 4, locked: 0 };

// The docker driven like a user (live.py run_panel), on the match scenario's
// 800 x 1200 canvas.
function checkPanel(panel) {
  assert.deepStrictEqual(panel.defaults, ['0 %', '0 %', '90°', '12 mm', '0°', '64']);
  assert.deepStrictEqual(panel.fields.gaps, [0, 0, 0, 0], 'grouped fields touch');
  assert.strictEqual(panel.fields.scrubbed, '15°', 'dragged 15 px');
  const { drag, type, locked } = CURSOR;
  assert.deepStrictEqual(panel.fields.cursors, [drag, drag, drag, type, drag, locked], 'cursor: drag until typing');
  assert.deepStrictEqual(panel.afterGenerate, [true, true, true], 'Generate draws the grid, its buttons shown');
  assert.deepStrictEqual(panel.typed, ['11°', '30°'], '0.2 rad read as 11°');
  assert.deepStrictEqual(panel.readBack, [[400, 600, 90, 11, 30, 12, 'h', 1200, 800]], 'typed and rolled values drawn');
  assert.deepStrictEqual(panel.printed, ['Background', 'Perspective [0, 0, 90, h]', 'Gridz']);
  assert.deepStrictEqual(panel.shownAgain, [false, true], 'Print hides the grid, the button shows it again');
  assert.ok(panel.guides && panel.guidesShownAlone.join() === 'guides 3VP [Gridz]', 'guides shown alone');
  assert.deepStrictEqual(panel.vpStates, ['✓', '✓', '✓']);
  assert.deepStrictEqual(panel.afterMatch, [false, 0, ['11°', '30°', '12°']], 'Match gives the grid back, Settings shown');
  assert.deepStrictEqual(panel.afterCrop.slice(1), [{ width: 600, height: 1100 }, '0 %', '0 %'], 'crop followed');
  checkCurvedPanel(panel);
  assert.deepStrictEqual(panel.afterDelete, [false, false, '0°'], 'Delete, defaults back');
  console.log('krita: docker panel: Generate, typed and dragged values, Print, Show, Persp. Match, crop, Delete');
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
  assert.deepStrictEqual(panel.curvedLayers, [true, true, true], 'curved grid: pixels and handles');
  assert.ok(panel.curvedNote.startsWith('Curved grid:'), `Match note: ${panel.curvedNote}`);
  assert.deepStrictEqual(panel.afterCancel, ['220°', '60 %'], 'Cancel keeps the curved grid');
  assert.deepStrictEqual(panel.curvedCrop, [{ width: 500, height: 1100 }, `${croppedFov}°`, '60 %'], 'curved crop followed');
  console.log('krita: docker curvature: 220° at 60 %, read back, Match note, Cancel, crop');
}

function main() {
  const { gridIndexes, task } = buildTask();
  checkReframe(runKrita(task, 'reframe').reframe);
  checkPanel(runKrita(task, 'panel').panel);
  const rest = runKrita(task, 'rest');
  checkMatchAndPrint(rest.match);
  checkGrids(rest, gridIndexes);
}

main();
