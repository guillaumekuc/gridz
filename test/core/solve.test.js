// Given what the user drew (three vanishing points, or one moved handle),
// when the camera is solved, then it is the camera those points come from.
const test = require('node:test');
const assert = require('assert');
const { loadCore } = require('./loadCore.js');

const { solve, geometry } = loadCore();
const CANVAS_UNIT = 400;
const TOLERANCE_DEGREES = 0.5;

function camera(degrees) {
  return {
    centerOfVision: { x: 400, y: 600 },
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

test('given two lines, when crossed, then the crossing is on both', () => {
  const crossing = solve.linesCrossing(
    [{ x: 0, y: 0 }, { x: 10, y: 10 }],
    [{ x: 0, y: 10 }, { x: 10, y: 0 }],
  );

  assert.strictEqual(crossing.x, 5);
  assert.strictEqual(crossing.y, 5);
});

test('given a vertical line, when crossed, then x is the vertical line', () => {
  const crossing = solve.linesCrossing(
    [{ x: 3, y: 0 }, { x: 3, y: 9 }],
    [{ x: 0, y: 1 }, { x: 10, y: 1 }],
  );

  assert.strictEqual(crossing.x, 3);
  assert.strictEqual(crossing.y, 1);
});

test('given parallel lines, when crossed, then there is no crossing', () => {
  const crossing = solve.linesCrossing(
    [{ x: 0, y: 0 }, { x: 10, y: 10 }],
    [{ x: 0, y: 5 }, { x: 10, y: 15 }],
  );

  assert.strictEqual(crossing.x, undefined);
});

test('given the three points of a grid, when matched, then the grid camera comes back', () => {
  const drawn = { fov: 60, rx: 70, ry: 60, rz: 5 };
  const points = geometry.vanishingPoints(camera(drawn), CANVAS_UNIT);
  const centerOfVision = solve.matchCenterOfVision(points);
  const matched = solve.matchCamera(points, centerOfVision, CANVAS_UNIT);

  assert.ok(Math.abs(centerOfVision.x - 400) <= 1 && Math.abs(centerOfVision.y - 600) <= 1);
  assertDegrees(matched.fovRadians, drawn.fov, 'fov');
  assertDegrees(matched.rotation.x, drawn.rx, 'rx');
  assertDegrees(matched.rotation.y, drawn.ry, 'ry');
  assertDegrees(matched.rotation.z, drawn.rz, 'rz');
});

test('given both side points on one side of the center of vision, when matched, then it is refused', () => {
  const points = {
    left: { x: -500, y: 600 },
    top: { x: 400, y: -900 },
    right: { x: -100, y: 600 },
  };

  assert.ok(solve.matchCenterOfVision(points).error);
});

function handles(points) {
  return {
    centerOfVision: points.centerOfVision,
    left: points.left,
    top: points.top,
    right: points.right,
  };
}

function grabFrom(startDegrees, targetDegrees, handle) {
  const start = camera(startDegrees);
  const target = camera(targetDegrees);
  const before = handles(geometry.vanishingPoints(start, CANVAS_UNIT));
  const after = { ...before };
  after[handle] = geometry.vanishingPoints(target, CANVAS_UNIT)[handle];
  start.radius = geometry.radiusFor(start.fovRadians, CANVAS_UNIT);

  return solve.grab(start, before, after);
}

test('given the left point moved to another ry, when grabbed, then ry follows and rx stays', () => {
  const start = { fov: 60, rx: 70, ry: 60, rz: 5 };
  const result = grabFrom(start, { ...start, ry: 40 }, 'left');

  assertDegrees(result.rotation.y, 40, 'ry');
  assertDegrees(result.rotation.x, 70, 'rx');
  assert.deepStrictEqual([...result.changedAxes], ['z', 'y']);
});

test('given the top point moved to another rx, when grabbed, then rx follows', () => {
  const start = { fov: 60, rx: 70, ry: 60, rz: 5 };
  const result = grabFrom(start, { ...start, rx: 80 }, 'top');

  assertDegrees(result.rotation.x, 80, 'rx');
  assertDegrees(result.rotation.z, 5, 'rz');
});

test('given no handle moved, when grabbed, then nothing changes', () => {
  const start = { fov: 60, rx: 70, ry: 60, rz: 5 };
  const result = grabFrom(start, start, 'left');

  assert.strictEqual(result.isUnchanged, true);
});

test('given two handles moved, when grabbed, then it is refused', () => {
  const start = camera({ fov: 60, rx: 70, ry: 60, rz: 5 });
  const before = handles(geometry.vanishingPoints(start, CANVAS_UNIT));
  const after = {
    ...before,
    left: { x: 1, y: 2 },
    right: { x: 3, y: 4 },
  };

  assert.ok(solve.grab(start, before, after).error);
});

test('given the left and right points of a camera and its center of vision, when matched with two points, then it is that camera, tilt included', () => {
  for (const tilt of [0, 20, -15]) {
    const drawn = camera({ fov: 60, rx: tilt, ry: 40, rz: 10 });
    const points = geometry.vanishingPoints(drawn, CANVAS_UNIT);

    const solved = solve.matchTwoPoints(points, drawn.centerOfVision, CANVAS_UNIT);

    assert.deepStrictEqual({ ...solved.centerOfVision }, { x: 400, y: 600 });
    assertDegrees(solved.fovRadians, 60, `field of view (rx ${tilt})`);
    assertDegrees(solved.rotation.x, tilt, 'rx');
    assertDegrees(solved.rotation.y, 40, 'ry');
    assertDegrees(solved.rotation.z, 10, 'rz');
  }
});

test('given a guess outside the circle through both points, when matched with two points, then it fails', () => {
  const points = { left: { x: 100, y: 500 }, right: { x: 900, y: 500 } };

  assert.ok(solve.matchTwoPoints(points, { x: 950, y: 400 }, CANVAS_UNIT).error);
  assert.ok(solve.matchTwoPoints(points, { x: 500, y: 950 }, CANVAS_UNIT).error);
  assert.ok(!solve.matchTwoPoints(points, { x: 500, y: 850 }, CANVAS_UNIT).error);
  assert.ok(solve.matchTwoPoints({ left: { x: 100, y: 0 }, right: { x: 100, y: 900 } }, { x: 100, y: 400 }, CANVAS_UNIT).error);
});

test('given one point, when matched, then the camera stays and the left point lands on it', () => {
  const previous = camera({ fov: 70, rx: 30, ry: 20, rz: 5 });

  const solved = solve.matchOnePoint({ x: 321.4, y: 222.6 }, previous, CANVAS_UNIT);
  const points = geometry.vanishingPoints(solved, CANVAS_UNIT);

  assert.deepStrictEqual({ ...solved.centerOfVision }, { x: 400, y: 600 });
  assert.ok(Math.hypot(points.left.x - 321.4, points.left.y - 222.6) <= 1.5, JSON.stringify(points.left));
  assertDegrees(solved.fovRadians, 70, 'field of view');
  assertDegrees(solved.rotation.z, 5, 'rz');
});

test('given one point on the center of vision, when matched, then it is a one-point view', () => {
  const previous = camera({ fov: 70, rx: 30, ry: 20, rz: 5 });

  const solved = solve.matchOnePoint({ x: 400, y: 600 }, previous, CANVAS_UNIT);

  assertDegrees(solved.rotation.x, 0, 'rx');
  assertDegrees(solved.rotation.y, 90, 'ry');
});

test('given an obtuse triangle, when matched, then it is refused: no camera sees it', () => {
  const points = { left: { x: 0, y: 500 }, top: { x: 450, y: 420 }, right: { x: 900, y: 500 } };

  assert.ok(solve.matchCenterOfVision(points).error);
});

test('given a tilted camera, when a side point is grabbed, then the horizon stays where rx puts it', () => {
  const start = { fov: 60, rx: 20, ry: 50, rz: 5 };
  const result = grabFrom(start, { ...start, ry: 30, rz: -10 }, 'right');

  assertDegrees(result.rotation.y, 30, 'ry');
  assertDegrees(result.rotation.z, -10, 'rz');
  assertDegrees(result.rotation.x, 20, 'rx');
});
