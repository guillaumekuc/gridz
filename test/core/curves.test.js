// Given a camera and a curvature, when the curved grid is built, then its
// handles match the doc 05 maths (docs/interactive/curved-math.js) and every
// drawn curve stays on one great circle of the view sphere.
const test = require('node:test');
const assert = require('assert');
const path = require('path');
const { loadCore } = require('./loadCore.js');

const { curves, geometry, rays } = loadCore();
const curvedMath = require(path.join(__dirname, '..', '..', 'docs', 'interactive', 'curved-math.js'));
const CANVAS = { width: 1600, height: 1200 };
const CANVAS_UNIT = 800;
const DEGREE = Math.PI / 180;
const FLATTEN_STEPS = 6;

function cameraOf(fovDegrees, rotationDegrees, centerOfVision) {
  return {
    centerOfVision: centerOfVision || { x: 800, y: 600 },
    fovRadians: fovDegrees * DEGREE,
    rotation: { x: rotationDegrees.x * DEGREE, y: rotationDegrees.y * DEGREE, z: rotationDegrees.z * DEGREE },
  };
}

function curvedMathSettings(camera, curveK) {
  return {
    k: curveK, fx: camera.centerOfVision.x, fy: camera.centerOfVision.y,
    rx: camera.rotation.x / DEGREE, ry: camera.rotation.y / DEGREE, rz: camera.rotation.z / DEGREE,
  };
}

function assertNear(actual, expected, tolerance, label) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} not within ${tolerance} of ${expected}`);
}

function dot(first, second) {
  return first.x * second.x + first.y * second.y + first.z * second.z;
}

function cross(first, second) {
  return {
    x: first.y * second.z - first.z * second.y,
    y: first.z * second.x - first.x * second.z,
    z: first.x * second.y - first.y * second.x,
  };
}

function unit3(vector) {
  const length = Math.hypot(vector.x, vector.y, vector.z);

  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

// The largest angle (radians) a polyline strays from the great circle
// through its first and last points.
function greatCircleError(polyline, lens) {
  const directions = polyline.map(([pointX, pointY]) => curves.unproject({ x: pointX, y: pointY }, lens));
  const normal = unit3(cross(directions[0], directions[directions.length - 1]));

  return Math.max(...directions.map((direction) => Math.abs(Math.asin(dot(normal, direction)))));
}

function lensOf(camera, curveK) {
  const lens = curves.lensFor(camera, CANVAS_UNIT, curveK);

  return { ...lens, rotationZ: 0 };
}

test('given k = 1, when the radius is computed, then it is the straight grid radius', () => {
  assertNear(curves.radiusFor(70 * DEGREE, CANVAS_UNIT, 1), geometry.radiusFor(70 * DEGREE, CANVAS_UNIT), 1e-9, 'R');
  assert.strictEqual(curves.isStraight(1), true);
  assert.strictEqual(curves.isStraight(0.5), false);
});

test('given a radius, when the field of view is read back, then it is the one that gave it', () => {
  for (const curveK of [1, 0.75, 0.5, 0.2, 0]) {
    const radius = curves.radiusFor(150 * DEGREE, CANVAS_UNIT, curveK);
    assertNear(curves.fovFor(radius, CANVAS_UNIT, curveK) / DEGREE, 150, 1e-9, `k ${curveK}`);
  }
});

test('given k = 1 values, when the curved handles are computed, then they are the straight grid handles', () => {
  const camera = cameraOf(90, { x: 20, y: 35, z: 0 });
  const straight = geometry.vanishingPoints(camera, CANVAS_UNIT);
  const curved = curves.vanishingPoints(camera, CANVAS_UNIT, 1);
  for (const name of ['left', 'top', 'right']) {
    assert.deepStrictEqual([curved[name].x, curved[name].y], [straight[name].x, straight[name].y], name);
  }
});

function assertSameHandle(handle, expected, label) {
  if (expected === null) {
    assert.ok(!geometry.isFinitePoint(handle), `${label} should be off the page`);
    return;
  }

  assertNear(handle.x, expected.x, 0.51, `${label}: x`);
  assertNear(handle.y, expected.y, 0.51, `${label}: y`);
}

test('given a curvature, when the handles are computed, then they match curved-math.js', () => {
  for (const curveK of [0.75, 0.5, 0.2, 0]) {
    const camera = cameraOf(140, { x: 20, y: 35, z: 15 });
    const settings = curvedMathSettings(camera, curveK);
    const radius = curvedMath.radius(CANVAS_UNIT, 140, curveK);
    const axes = curvedMath.axes(settings);
    const curved = curves.vanishingPoints(camera, CANVAS_UNIT, curveK);
    assertNear(curved.radius, radius, 1e-6, `R at k ${curveK}`);
    for (const [name, axis] of [['left', axes.l], ['top', axes.t], ['right', axes.r]]) {
      assertSameHandle(curved[name], curvedMath.project(axis, settings, radius), `${name} at k ${curveK}`);
    }
  }
});

test('given a curvature, when the grid is drawn, then every curve stays on its great circle within a pixel', () => {
  for (const curveK of [0.8, 0.5, 0.2, 0]) {
    const camera = cameraOf(150, { x: 25, y: 40, z: 0 });
    const lens = lensOf(camera, curveK);
    const lists = curves.curveLists(camera, CANVAS_UNIT, curveK, CANVAS, 32);
    assert.ok(lists.length > 0, `k ${curveK}: no curves`);
    for (const polyline of curves.flatten(lists, FLATTEN_STEPS)) {
      assert.ok(greatCircleError(polyline, lens) * lens.radius < 1.5, `k ${curveK}: a curve leaves its circle`);
    }
  }
});

test('given a curvature, when the grid is drawn, then every curve touches the canvas and has no NaN', () => {
  const camera = cameraOf(200, { x: 10, y: 45, z: 30 });
  const lists = curves.curveLists(camera, CANVAS_UNIT, 0.5, CANVAS, 64);
  for (const list of lists) {
    assert.ok(list.every((point) => point.every(Number.isFinite)), 'NaN in a curve');
    assert.ok(list.some(([pointX, pointY]) => pointX >= -1 && pointX <= CANVAS.width + 1 &&
      pointY >= -1 && pointY <= CANVAS.height + 1), 'a curve misses the canvas');
  }
});

test('given a vanishing point on the canvas, when the grid is drawn, then its family has as many lines as a straight one', () => {
  const camera = cameraOf(120, { x: 0, y: 0, z: 0 });
  const curvedCount = curves.curveLists(camera, CANVAS_UNIT, 0.5, CANVAS, 64).length;

  assert.ok(curvedCount >= 64 + 2 * 32, `only ${curvedCount} curves`);
});

test('given the Béziers, when the path is built, then it holds far fewer points than the samples', () => {
  const camera = cameraOf(150, { x: 25, y: 40, z: 0 });
  const lists = curves.curveLists(camera, CANVAS_UNIT, 0.5, CANVAS, 64);
  const pointCount = lists.reduce((sum, list) => sum + list.length, 0);

  assert.ok(pointCount / lists.length < 12, `${pointCount / lists.length} points per curve`);
});

test('given a curved grid, when its handles are read back as straight ones, then cameraFromGrid finds its rotations', () => {
  for (const curveK of [0.75, 0.5, 0.2]) {
    const camera = cameraOf(110, { x: 20, y: 35, z: 10 });
    const handles = curves.vanishingPoints(camera, CANVAS_UNIT, curveK);
    const lens = curves.lensFor(camera, CANVAS_UNIT, curveK);
    const straight = curves.straightHandles(handles, lens, CANVAS_UNIT);
    const solved = geometry.cameraFromGrid(straight, CANVAS_UNIT, camera);
    for (const axis of ['x', 'y', 'z']) {
      assertNear(solved.rotation[axis] / DEGREE, camera.rotation[axis] / DEGREE, 0.2, `r${axis} at k ${curveK}`);
    }
  }
});

// A curve may end off the canvas, or at its VP or anti-VP: anywhere else on
// the canvas it was cut where the grid should go on.
function endsWhereItShould([pointX, pointY], poles) {
  const isOff = pointX <= 1 || pointX >= CANVAS.width - 1 || pointY <= 1 || pointY >= CANVAS.height - 1;

  return isOff || poles.some((pole) => pole !== null && Math.hypot(pointX - pole.x, pointY - pole.y) < 2);
}

test('given a field of view past 180°, when the grid is drawn, then no curve stops inside the canvas near the rim', () => {
  for (const [curveK, fovDegrees] of [[0.45, 340], [0.4, 300], [0.3, 359], [0.25, 300]]) {
    const camera = cameraOf(fovDegrees, { x: 20, y: 45, z: 0 });
    const lens = curves.lensFor(camera, CANVAS_UNIT, curveK);
    const axes = geometry.axisDirections(camera.rotation);
    const poles = [];
    for (const axis of [axes.left, axes.top, axes.right]) {
      poles.push(curves.project(axis, lens), curves.project({ x: -axis.x, y: -axis.y, z: -axis.z }, lens));
    }
    const ends = curves.curveLists(camera, CANVAS_UNIT, curveK, CANVAS, 64)
      .flatMap((list) => [list[0], list[list.length - 1]]);
    for (const end of ends) {
      assert.ok(endsWhereItShould(end, poles), `k ${curveK}, FoV ${fovDegrees}: a curve stops at ${end[0]}, ${end[1]}`);
    }
  }
});

// The great circle through two axes is square to the third one.
function curvesSquareTo(axis, polylines, lens) {
  return polylines.filter((polyline) => polyline.every(([pointX, pointY]) =>
    Math.abs(dot(axis, curves.unproject({ x: pointX, y: pointY }, lens))) * lens.radius < 1.5));
}

// Another of the curves passes where this one's middle point is.
function isOverlapped(polyline, others) {
  const [middleX, middleY] = polyline[Math.floor(polyline.length / 2)];

  return others.some((other) => other !== polyline &&
    other.some(([pointX, pointY]) => Math.hypot(pointX - middleX, pointY - middleY) < 5));
}

test('given a curved grid, when it is drawn, then the circles joining two vanishing points are there, nothing twice', () => {
  for (const [curveK, fovDegrees] of [[0.8, 100], [0.5, 150], [0.3, 200]]) {
    const camera = cameraOf(fovDegrees, { x: 25, y: 40, z: 0 });
    const lists = curves.curveLists(camera, CANVAS_UNIT, curveK, CANVAS, 64);
    const polylines = curves.flatten(lists, FLATTEN_STEPS);
    const axes = geometry.axisDirections(camera.rotation);
    for (const name of ['left', 'top', 'right']) {
      const joining = curvesSquareTo(axes[name], polylines, lensOf(camera, curveK));
      assert.ok(joining.length >= 1, `k ${curveK}, square to ${name}: missing`);
      assert.ok(!joining.some((polyline) => isOverlapped(polyline, joining)), `k ${curveK}, square to ${name}: drawn twice`);
    }
  }
});

const WIDE_CANVAS = { width: 4000, height: 2000 };
const HALF_CIRCLE_SAMPLES = 1500;
const CELL = 20;

function range(count) {
  return Array.from({ length: count }, (unused, index) => index);
}

function isInside(point) {
  return point !== null && point.x > 5 && point.x < WIDE_CANVAS.width - 5 &&
    point.y > 5 && point.y < WIDE_CANVAS.height - 5;
}

// One line of the grid on the canvas, from the maths alone: its half great
// circle finely sampled.
function circlePoints(axis, across, lens) {
  return range(HALF_CIRCLE_SAMPLES + 1).map((sample) => {
    const cosine = Math.cos(Math.PI * sample / HALF_CIRCLE_SAMPLES);
    const sine = Math.sin(Math.PI * sample / HALF_CIRCLE_SAMPLES);

    return curves.project({
      x: cosine * axis.x + sine * across.x,
      y: cosine * axis.y + sine * across.y,
      z: cosine * axis.z + sine * across.z,
    }, lens);
  }).filter(isInside);
}

// Every line at the coarsest step, `rayCount` half circles per family.
function expectedPoints(camera, lens, rayCount) {
  return rays.familiesOf(geometry.axisDirections(camera.rotation)).flatMap((family) =>
    range(rayCount).flatMap((step) =>
      circlePoints(family.axis, rays.acrossAt(family, step * 2 * Math.PI / rayCount), lens)));
}

function cellAt(pointX, pointY) {
  return `${Math.floor(pointX / CELL)},${Math.floor(pointY / CELL)}`;
}

function chordCells([startX, startY], [endX, endY]) {
  const steps = Math.max(1, Math.ceil(Math.hypot(endX - startX, endY - startY) / 8));

  return range(steps + 1).map((step) =>
    cellAt(startX + (endX - startX) * step / steps, startY + (endY - startY) * step / steps));
}

// The CELL px squares the polylines go through.
function cellsOf(polylines) {
  return new Set(polylines.flatMap((polyline) =>
    polyline.slice(1).flatMap((point, index) => chordCells(polyline[index], point))));
}

function isDrawn(point, cells) {
  return [-CELL, 0, CELL].some((offsetX) =>
    [-CELL, 0, CELL].some((offsetY) => cells.has(cellAt(point.x + offsetX, point.y + offsetY))));
}

// settings: curveK, field of view, rotations X, Y, Z (degrees), center of vision.
function assertNoHole([curveK, fovDegrees, pitch, yaw, roll, centerX, centerY]) {
  const camera = cameraOf(fovDegrees, { x: pitch, y: yaw, z: roll }, { x: centerX, y: centerY });
  const canvasUnit = WIDE_CANVAS.width / 2;
  const lens = curves.lensFor(camera, canvasUnit, curveK);
  const cells = cellsOf(curves.flatten(curves.curveLists(camera, canvasUnit, curveK, WIDE_CANVAS, 64), 8));
  const missing = expectedPoints(camera, lens, 64).filter((point) => !isDrawn(point, cells));
  assert.strictEqual(missing.length, 0, `k ${curveK}, FoV ${fovDegrees}: missing at ${JSON.stringify(missing[0])}`);
}

test('given a vanishing point near the canvas edge, when the grid is drawn, then the lines on its short side are there', () => {
  for (const settings of [
    [0.45, 90, 0, -47, 0, 2000, 1200], [0.45, 90, 0, 47, 0, 2000, 1200],
    [0.1, 125.3, 28.4, -67.8, -70.3, 5136.9, -152.4], [0.3, 66, 29.1, 56.8, 0, 2335.7, 313.4],
  ]) {
    assertNoHole(settings);
  }
});

test('given a wide view, when a line crosses the canvas between two samples near the rim, then it is there', () => {
  for (const settings of [
    [0.95, 186.5, -82.6, -16.5, -84.7, 4739.4, 1745], [0.6, 296.5, 8, -0.3, 0, -109.2, 2307.6],
    [0.95, 185.9, -60.2, 47.5, 0, 1159, 2186], [0.9, 197.5, 70.7, 19.1, -71.6, 1869.1, 187.7],
  ]) {
    assertNoHole(settings);
  }
});
