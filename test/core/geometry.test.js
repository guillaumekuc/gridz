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

test('given rx = 0 and ry = 0, when the points are computed, then left is at infinity and right at the center of vision', () => {
  const points = geometry.vanishingPoints(camera({ fov: 90, rx: 0, ry: 0, rz: 0 }), 960);

  assert.strictEqual(points.left.x, -Infinity);
  assert.strictEqual(points.right.x, 960);
  assert.strictEqual(points.right.y, 540);
});

// Camera model: the scene turns by rx in front of a fixed camera.
test('given rx, when the points are computed, then the horizon leaves the center of vision and the top point is on the other side', () => {
  const tilt = geometry.toRadians(20);
  const turn = geometry.toRadians(30);
  const points = geometry.vanishingPoints(camera({ fov: 90, rx: 20, ry: 30, rz: 0 }), 960);

  assert.ok(Math.abs(points.left.y - (540 + 960 * Math.tan(tilt))) <= 1, `left y ${points.left.y}`);
  assert.ok(Math.abs(points.right.y - points.left.y) <= 1, 'left and right on one horizon');
  assert.ok(Math.abs(points.top.y - (540 - 960 / Math.tan(tilt))) <= 1, `top y ${points.top.y}`);
  assert.ok(Math.abs(points.right.x - (960 + 960 * Math.tan(turn) / Math.cos(tilt))) <= 1, `right x ${points.right.x}`);
});

test('given three finite points, when the center of vision is asked, then it is their orthocentre', () => {
  const points = geometry.vanishingPoints(camera({ fov: 70, rx: 25, ry: 40, rz: 10 }), 960);
  const toLeft = { x: points.left.x - 960, y: points.left.y - 540 };
  const toRight = { x: points.right.x - 960, y: points.right.y - 540 };
  const toTop = { x: points.top.x - 960, y: points.top.y - 540 };
  const perpendicular = (first, second) =>
    Math.abs(first.x * second.x + first.y * second.y) / (Math.hypot(first.x, first.y) * Math.hypot(second.x, second.y));

  // the center of vision to one point is perpendicular to the line through the other two
  assert.ok(perpendicular(toTop, { x: toRight.x - toLeft.x, y: toRight.y - toLeft.y }) < 0.002, 'top altitude');
  assert.ok(perpendicular(toLeft, { x: toRight.x - toTop.x, y: toRight.y - toTop.y }) < 0.002, 'left altitude');
});

test('given rx = 90, when the points are computed, then the top point is on the center of vision and the sides at infinity', () => {
  const points = geometry.vanishingPoints(camera({ fov: 60, rx: 90, ry: 30, rz: 0 }), 960);

  assert.deepStrictEqual([points.top.x, points.top.y], [960, 540]);
  assert.ok(!Number.isFinite(points.left.x) && points.left.direction, 'left at infinity, with a direction');
  assert.ok(!Number.isFinite(points.right.y) && points.right.direction, 'right at infinity, with a direction');
});

function seededRandom(seed) {
  let state = seed;

  return () => {
    state = (state * 16807) % 2147483647;

    return state / 2147483647;
  };
}

function assertRedrawn(points, redrawn, label) {
  for (const name of ['left', 'top', 'right']) {
    if (Number.isFinite(points[name].x) && Number.isFinite(points[name].y)) {
      const reach = Math.max(1, Math.hypot(points[name].x - 960, points[name].y - 540));
      const gap = Math.hypot(redrawn[name].x - points[name].x, redrawn[name].y - points[name].y);
      assert.ok(gap <= 2 || gap / reach < 0.01, `${name} of ${label}: ${gap} px off`);
    }
  }
}

test('given random cameras, when drawn and read back, then they draw the same points', () => {
  const random = seededRandom(7);
  for (let index = 0; index < 500; index++) {
    // away from the views within a few degrees of rx ±90 (top on the center of vision)
    const tilt = (random() * 160 - 80) + (random() < 0.5 ? 0 : 180);
    const drawn = camera({ fov: 30 + random() * 100, rx: tilt, ry: random() * 360 - 180, rz: random() * 360 - 180 });
    const points = geometry.vanishingPoints(drawn, 960);
    const back = geometry.cameraFromGrid(points, 960, { fovRadians: 1, rotation: {} });

    assertRedrawn(points, geometry.vanishingPoints(back, 960), JSON.stringify(drawn.rotation));
  }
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

test('given an infinite or huge angle, when wrapped, then it returns at once', () => {
  assert.strictEqual(geometry.wrapToHalfTurn(Infinity), Infinity);
  assert.ok(Number.isNaN(geometry.nearestHalfTurn(NaN, 0)));
  assert.strictEqual(geometry.nearestHalfTurn(0.5, -Infinity), 0.5);
  assertDegrees(geometry.wrapToHalfTurn(geometry.toRadians(-370)), -10, 'wrapped');
  assertDegrees(geometry.wrapToHalfTurn(1e12 * 2 * Math.PI + 0.25), 0.25 * 180 / Math.PI, 'huge');
  assertDegrees(geometry.nearestHalfTurn(geometry.toRadians(1e6 * 180 + 20), 0), 20, 'huge');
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

test('given a crop, when the camera is moved, then rotations stay and the field of view follows the smaller canvas', () => {
  const moved = geometry.movedCamera(
    camera({ fov: 90, rx: 20, ry: 30, rz: 5 }),
    960,
    600,
    { centerOfVision: { x: 660, y: 340 }, scale: 1, angle: 0 },
  );

  assert.deepStrictEqual([moved.centerOfVision.x, moved.centerOfVision.y], [660, 340]);
  assertDegrees(moved.fovRadians, geometry.toDegrees(2 * Math.atan(600 / 960)), 'fov');
  assertDegrees(moved.rotation.x, 20, 'rx');
  assertDegrees(moved.rotation.y, 30, 'ry');
  assertDegrees(moved.rotation.z, 5, 'rz');
});

test('given an image rotated 90° clockwise at half size, when the camera is moved, then rz turns and the field of view is read on the turned canvas', () => {
  // Axis v: half the height, 540 before, 480 after (1080 × 1920 at half size).
  const moved = geometry.movedCamera(
    camera({ fov: 60, rx: 0, ry: 45, rz: 0 }),
    540,
    480,
    { centerOfVision: { x: 270, y: 480 }, scale: 0.5, angle: Math.PI / 2 },
  );

  const radius = 0.5 * (540 / Math.tan(Math.PI / 6));
  assertDegrees(moved.fovRadians, geometry.toDegrees(2 * Math.atan(480 / radius)), 'fov');
  assertDegrees(moved.rotation.z, 90, 'rz');
  assertDegrees(moved.rotation.y, 45, 'ry');
});

test('a point as centered % and back: the center is 0, up is +', () => {
  const center = geometry.centeredFromPixels({ x: 960, y: 540 }, CANVAS);
  const corner = geometry.centeredFromPixels({ x: 1920, y: 0 }, CANVAS);
  const back = geometry.pixelsFromCentered({ x: -50, y: -50 }, CANVAS);

  assert.deepStrictEqual([center.x, center.y], [0, 0]);
  assert.deepStrictEqual([corner.x, corner.y], [100, 100]);
  assert.deepStrictEqual([back.x, back.y], [480, 810]);
});
