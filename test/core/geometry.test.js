// Given a camera, when its vanishing points are computed and read back, then
// the same camera comes out (up to the half turns that draw the same grid).
const test = require('node:test');
const assert = require('assert');
const { loadCore } = require('./loadCore.js');

const { geometry } = loadCore();
const CANVAS = { width: 1920, height: 1080 };
const TOLERANCE_DEGREES = 0.5;

function camera(degrees) {
  return {
    centerOfVision: { x: 960, y: 540 },
    fovRadians: geometry.toRadians(degrees.fov),
    rotation: {
      x: geometry.toRadians(degrees.rx),
      y: geometry.toRadians(degrees.ry),
      z: geometry.toRadians(degrees.rz),
    },
  };
}

function assertDegrees(actualRadians, expectedDegrees, label) {
  const actual = geometry.toDegrees(actualRadians);
  assert.ok(
    Math.abs(actual - expectedDegrees) < TOLERANCE_DEGREES,
    `${label}: ${actual} instead of ${expectedDegrees}`,
  );
}

test('given the field-of-view axis, when the canvas unit is asked, then it is half that side', () => {
  assert.strictEqual(geometry.canvasUnitFor(CANVAS, 'h'), 960);
  assert.strictEqual(geometry.canvasUnitFor(CANVAS, 'v'), 540);
  assert.strictEqual(geometry.canvasUnitFor(CANVAS, 'k'), 1101);
  assert.strictEqual(geometry.canvasUnitFor(CANVAS, 'other'), undefined);
});

test('given a 90° field of view, when the radius is asked, then it equals the canvas unit', () => {
  const radius = geometry.radiusFor(Math.PI / 2, 960);

  assert.ok(Math.abs(radius - 960) < 1e-9);
});

test('given a camera with finite points, when drawn and read back, then the camera is unchanged', () => {
  const cases = [
    { fov: 90, rx: 60, ry: 30, rz: 15 },
    { fov: 75, rx: 70, ry: 60, rz: 5 },
  ];
  for (const degrees of cases) {
    const points = geometry.vanishingPoints(camera(degrees), 960);
    const back = geometry.cameraFromGrid(points, 960, camera(degrees));

    assertDegrees(back.fovRadians, degrees.fov, 'fov');
    assertDegrees(back.rotation.x, degrees.rx, 'rx');
    assertDegrees(back.rotation.y, degrees.ry, 'ry');
    assertDegrees(back.rotation.z, degrees.rz, 'rz');
  }
});

function assertSamePoint(actual, expected, label) {
  const gap = Math.hypot(actual.x - expected.x, actual.y - expected.y);
  assert.ok(gap <= 2, `${label}: ${gap} px apart`);
}

// rx 120, ry 135, rz -40 reads back as 60, 45, 140: the same three points.
test('given a camera past 90°, when read back, then it draws the same grid', () => {
  const drawn = camera({ fov: 60, rx: 120, ry: 135, rz: -40 });
  const points = geometry.vanishingPoints(drawn, 960);
  const back = geometry.cameraFromGrid(points, 960, drawn);
  const redrawn = geometry.vanishingPoints(back, 960);

  assertSamePoint(redrawn.left, points.left, 'left');
  assertSamePoint(redrawn.right, points.right, 'right');
  assertSamePoint(redrawn.top, points.top, 'top');
});

test('given ry = 0, when the points are computed, then left is at infinity and right at the center of vision', () => {
  const points = geometry.vanishingPoints(camera({ fov: 90, rx: 90, ry: 0, rz: 0 }), 960);

  assert.strictEqual(points.left.x, -Infinity);
  assert.strictEqual(points.right.x, 960);
  assert.strictEqual(points.right.y, 540);
});

test('given rx = 180 and ry = 90, when read back, then rx is 180, not NaN', () => {
  const drawn = camera({ fov: 90, rx: 180, ry: 90, rz: 90 });
  const points = geometry.vanishingPoints(drawn, 960);
  const back = geometry.cameraFromGrid(points, 960, drawn);

  assertDegrees(back.rotation.x, 180, 'rx');
  assertDegrees(back.rotation.y, 90, 'ry');
});

test('given an angle past a half turn, when kept near the previous one, then it stays within ±180°', () => {
  const near = geometry.nearestHalfTurn(geometry.toRadians(10), geometry.toRadians(170));

  assertDegrees(near, 190 - 360, 'nearest');
  assertDegrees(geometry.wrapToHalfTurn(geometry.toRadians(370)), 10, 'wrapped');
});

test('given a point at infinity, when moved into the camera frame, then its direction survives', () => {
  const inFrame = geometry.toCameraFrame(
    { x: -Infinity, y: Infinity },
    { x: 0, y: 0 },
    0,
  );

  assert.strictEqual(inFrame.x, -Infinity);
  assert.strictEqual(inFrame.y, Infinity);
});

test('given a crop, when a printed perspective is moved, then its center of vision shifts and its focal distance stays', () => {
  const change = geometry.frameChange(
    { centerOfVision: { x: 960, y: 540 }, radius: 960, rotationZ: 0 },
    { centerOfVision: { x: 760, y: 440 }, radius: 960, rotationZ: 0 },
  );
  const moved = geometry.reframedPerspective(
    { centerOfVision: { x: 1000, y: 500 }, fovRadians: geometry.toRadians(90), axis: 'h' },
    change,
    CANVAS,
    { width: 1200, height: 800 },
  );

  assert.deepStrictEqual([moved.centerOfVision.x, moved.centerOfVision.y], [800, 400]);
  assertDegrees(moved.fovRadians, geometry.toDegrees(2 * Math.atan(600 / 960)), 'fov');
});

test('given an image resized to half, when a printed perspective is moved, then its field of view stays', () => {
  const change = geometry.frameChange(
    { centerOfVision: { x: 960, y: 540 }, radius: 960, rotationZ: 0 },
    { centerOfVision: { x: 480, y: 270 }, radius: 480, rotationZ: 0 },
  );
  const moved = geometry.reframedPerspective(
    { centerOfVision: { x: 100, y: 200 }, fovRadians: geometry.toRadians(60), axis: 'v' },
    change,
    CANVAS,
    { width: 960, height: 540 },
  );

  assert.deepStrictEqual([moved.centerOfVision.x, moved.centerOfVision.y], [50, 100]);
  assertDegrees(moved.fovRadians, 60, 'fov');
});
