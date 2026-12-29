// Given a camera, when the straight grid is traced, then its lines run
// border to border, turn by equal angles in space around each axis and
// always hold the lines joining two vanishing points, each drawn once.
const test = require('node:test');
const assert = require('assert');
const { loadCore } = require('./loadCore.js');

const { rays, geometry, curves } = loadCore();
const CANVAS = { width: 1200, height: 800 };
const CANVAS_UNIT = 600;
const RAY_COUNT = 64;
const DEGREE = Math.PI / 180;
const EDGE_TOLERANCE = 1e-6;
const SAME_LINE_PX = 1e-6;

function cameraOf(fovDegrees, [rotationX, rotationY, rotationZ], centerOfVision) {
  return {
    centerOfVision: centerOfVision || { x: 600, y: 400 },
    fovRadians: fovDegrees * DEGREE,
    rotation: { x: rotationX * DEGREE, y: rotationY * DEGREE, z: rotationZ * DEGREE },
  };
}

// Repeatable random cameras (mulberry32), centers of vision off the canvas too.
function randomCameras(count) {
  let seed = 7;
  const random = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;

    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const within = (minimum, maximum) => minimum + random() * (maximum - minimum);

  return Array.from({ length: count }, () => cameraOf(within(15, 130),
    [within(-85, 85), within(-180, 180), within(-180, 180)],
    { x: within(-300, 1500), y: within(-200, 1000) }));
}

const CAMERAS = [
  cameraOf(90, [0, 35, 0]), cameraOf(90, [20, 35, 0]), cameraOf(60, [15, 50, 12]),
  cameraOf(90, [0, 0, 0]), cameraOf(90, [90, 0, 0]), cameraOf(60, [0, 90, 30]),
].concat(randomCameras(300));

function trace(camera, rayCount) {
  return rays.gridSegments(camera, CANVAS_UNIT, CANVAS, rayCount || RAY_COUNT);
}

function isOnBorder([pointX, pointY]) {
  return Math.abs(pointX) < EDGE_TOLERANCE || Math.abs(pointX - CANVAS.width) < EDGE_TOLERANCE ||
    Math.abs(pointY) < EDGE_TOLERANCE || Math.abs(pointY - CANVAS.height) < EDGE_TOLERANCE;
}

// The three planes holding two axes, as page lines (normal · point + offset = 0): each
// one's normal is the third axis.
function joiningLines(camera) {
  const radius = geometry.radiusFor(camera.fovRadians, CANVAS_UNIT);
  const axes = geometry.axisDirections(camera.rotation);
  const { x: centerX, y: centerY } = camera.centerOfVision;
  const cosine = Math.cos(camera.rotation.z);
  const sine = Math.sin(camera.rotation.z);

  return ['top', 'left', 'right'].map((name) => {
    const { x, y, z } = axes[name];
    const normalX = cosine * x - sine * y;
    const normalY = sine * x + cosine * y;
    const flat = Math.hypot(normalX, normalY);

    return { normalX: normalX / flat, normalY: normalY / flat,
      offset: (z * radius - normalX * centerX - normalY * centerY) / flat };
  }).filter((line) => Number.isFinite(line.offset));
}

function distanceTo(line, [pointX, pointY]) {
  return Math.abs(line.normalX * pointX + line.normalY * pointY + line.offset);
}

function crossesCanvas(line) {
  const sides = [[0, 0], [CANVAS.width, 0], [CANVAS.width, CANVAS.height], [0, CANVAS.height]]
    .map(([pointX, pointY]) => line.normalX * pointX + line.normalY * pointY + line.offset);

  return Math.min(...sides) < -1 && Math.max(...sides) > 1;
}

function countOn(line, segments) {
  return segments.filter((segment) => segment.every((point) => distanceTo(line, point) < SAME_LINE_PX)).length;
}

test('given any camera, when the grid is traced, then each line joining two vanishing points is drawn once', () => {
  let checked = 0;
  const cases = CAMERAS.flatMap((camera) => [16, 34, 64].map((rayCount) => ({ camera, rayCount })));
  for (const { camera, rayCount } of cases) {
    const segments = trace(camera, rayCount);
    for (const line of joiningLines(camera).filter(crossesCanvas)) {
      assert.strictEqual(countOn(line, segments), 1, JSON.stringify({ camera, rayCount, line }));
      checked++;
    }
  }
  assert.ok(checked > 500, `only ${checked} lines checked`);
});

test('given any camera, when the grid is traced, then every line runs border to border', () => {
  for (const camera of CAMERAS) {
    for (const segment of trace(camera)) {
      assert.strictEqual(segment.length, 2);
      assert.ok(segment.every(isOnBorder), `${segment} off the border`);
    }
  }
});

test('given any camera, when the grid is traced, then its line count stays near the subdivisions', () => {
  for (const camera of CAMERAS) {
    const count = trace(camera).length;
    assert.ok(count >= 3 * 32 * 0.7 - 6 && count <= 3 * 32 * 1.42 + 3, `${count} lines: ${JSON.stringify(camera)}`);
  }
});

test('given a point on the canvas, when its lines are traced, then they turn by equal angles in space', () => {
  // Facing the right axis: turns in space around it are turns on the page.
  const fan = rays.fanThrough({ x: 600, y: 400 }, cameraOf(90, [0, 0, 0]), CANVAS_UNIT, CANVAS, RAY_COUNT);
  assert.strictEqual(fan.angles.length, 32);
  for (let index = 1; index < fan.angles.length; index++) {
    const turn = Math.abs(fan.angles[index] - fan.angles[index - 1]) % Math.PI;
    assert.ok(Math.abs(Math.min(turn, Math.PI - turn) - Math.PI / 32) < 1e-9);
  }
});

test('given a point at infinity, when its lines are traced, then they are parallel', () => {
  // Level and facing the right axis: the top family is vertical, first in the list.
  const vertical = trace(cameraOf(90, [0, 0, 0])).filter(([start, end]) => Math.abs(start[0] - end[0]) < 1e-6);
  assert.ok(vertical.length > 20, `${vertical.length} vertical lines`);
});

test('given fewer subdivisions, when the grid is traced, then its lines are among the full grid lines', () => {
  const camera = cameraOf(60, [15, 50, 12]);
  const full = trace(camera, 64).map(String);

  assert.ok(trace(camera, 16).map(String).every((segment) => full.includes(segment)));
});

test('given a grid, when the fan of a vanishing point is asked, then each angle is a drawn line through it', () => {
  const camera = cameraOf(60, [15, 50, 12]);
  const segments = trace(camera);
  const handles = geometry.vanishingPoints(camera, CANVAS_UNIT);
  for (const name of ['left', 'top', 'right']) {
    const fan = rays.fanThrough(handles[name], camera, CANVAS_UNIT, CANVAS, RAY_COUNT);
    assert.ok(Math.hypot(fan.point.x - handles[name].x, fan.point.y - handles[name].y) < 0.71, name);
    for (const angle of fan.angles) {
      const line = { normalX: -Math.sin(angle), normalY: Math.cos(angle) };
      line.offset = -line.normalX * fan.point.x - line.normalY * fan.point.y;
      assert.ok(!crossesCanvas(line) || countOn(line, segments) === 1, `${name}: ${angle} not drawn once`);
    }
  }
  assert.strictEqual(rays.fanThrough({ x: 1, y: 1 }, camera, CANVAS_UNIT, CANVAS, RAY_COUNT), null);
});

// Curvature just off 0 %: the same lines, within the little the lens moves them.
test('given a grid, when it starts to curve, then its lines do not jump', () => {
  const curveK = 0.999;
  for (const camera of CAMERAS.slice(0, 40)) {
    const segments = trace(camera).filter(([start, end]) => Math.hypot(end[0] - start[0], end[1] - start[1]) > 60);
    const curved = curves.flatten(curves.curveLists(camera, CANVAS_UNIT, curveK, CANVAS, RAY_COUNT), 4);
    const radius = geometry.radiusFor(camera.fovRadians, CANVAS_UNIT);
    const reach = Math.max(...[[0, 0], [1200, 0], [1200, 800], [0, 800]].map(([cornerX, cornerY]) =>
      Math.hypot(cornerX - camera.centerOfVision.x, cornerY - camera.centerOfVision.y)));
    // d/dk of R·tan(kθ)/k, over the change in k, doubled.
    const tolerance = 1 + 2 * (1 - curveK) * (radius + reach * reach / radius) * Math.atan(reach / radius) + 0.01 * reach;
    for (const [start, end] of segments) {
      const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
      const nearest = Math.min(...curved.map((polyline) => distanceToPolyline(middle, polyline)));
      assert.ok(nearest < tolerance, `${nearest} px over ${tolerance}: ${JSON.stringify(camera)}`);
    }
  }
});

function distanceToPolyline([pointX, pointY], polyline) {
  let nearest = Infinity;
  for (let index = 1; index < polyline.length; index++) {
    const [startX, startY] = polyline[index - 1];
    const alongX = polyline[index][0] - startX;
    const alongY = polyline[index][1] - startY;
    const length = alongX * alongX + alongY * alongY || 1;
    const part = Math.max(0, Math.min(1, ((pointX - startX) * alongX + (pointY - startY) * alongY) / length));
    nearest = Math.min(nearest, Math.hypot(pointX - startX - part * alongX, pointY - startY - part * alongY));
  }

  return nearest;
}

test('given fan angles, when the nearest is asked, then half a turn is the same line and taken ones are skipped', () => {
  const angles = [0, Math.PI / 4, Math.PI / 2];

  assert.strictEqual(rays.nearestAngle(angles, Math.PI / 4 + 0.1), 1);
  assert.strictEqual(rays.nearestAngle(angles, Math.PI + 0.05), 0);
  assert.strictEqual(rays.nearestAngle(angles, Math.PI / 4, [1]), 0);
  assert.strictEqual(rays.nearestAngle([0], 0, [0]), -1);
});
