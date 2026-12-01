// Given a vanishing point (or a direction at infinity), when the rays are
// traced, then every segment runs border to border inside the canvas.
const test = require('node:test');
const assert = require('assert');
const { loadCore } = require('./loadCore.js');

const { rays, geometry } = loadCore();
const CANVAS = { width: 800, height: 600 };
const EDGE_TOLERANCE = 1e-6;

function isOnBorder([pointX, pointY]) {
  return (
    Math.abs(pointX) < EDGE_TOLERANCE ||
    Math.abs(pointX - CANVAS.width) < EDGE_TOLERANCE ||
    Math.abs(pointY) < EDGE_TOLERANCE ||
    Math.abs(pointY - CANVAS.height) < EDGE_TOLERANCE
  );
}

function assertBorderToBorder(segments) {
  for (const segment of segments) {
    assert.strictEqual(segment.length, 2);
    assert.ok(isOnBorder(segment[0]), `start ${segment[0]} off the border`);
    assert.ok(isOnBorder(segment[1]), `end ${segment[1]} off the border`);
  }
}

// The first and last lines only touch a corner: zero-length segments.
function isNotCorner([[startX, startY], [endX, endY]]) {
  return startX !== endX || startY !== endY;
}

function slopeOf([[startX, startY], [endX, endY]]) {
  return (endY - startY) / (endX - startX);
}

test('given a point inside the canvas, when rays are traced, then half the ray count cover 180°', () => {
  const segments = rays.fromPoint({ x: 400, y: 300 }).segments(CANVAS, 72);

  assert.strictEqual(segments.length, 36);
  assertBorderToBorder(segments);
});

test('given a point outside the canvas, when rays are traced, then each one reaches the canvas', () => {
  const segments = rays.fromPoint({ x: -900, y: 250 }).segments(CANVAS, 32);

  assert.ok(segments.length > 0 && segments.length <= 17);
  assertBorderToBorder(segments);
});

test('given a slanted direction, when parallel lines are traced, then they share one slope', () => {
  const angle = geometry.toRadians(20);
  const segments = rays.parallel(angle).segments(CANVAS, 48);

  assertBorderToBorder(segments);
  for (const segment of segments.filter(isNotCorner)) {
    assert.ok(Math.abs(slopeOf(segment) - Math.tan(angle)) < 1e-9);
  }
});

test('given a vertical direction, when parallel lines are traced, then they split the width evenly', () => {
  const segments = rays.parallel(Math.PI / 2).segments(CANVAS, 8);

  assert.strictEqual(segments.length, 5);
  assert.strictEqual(
    JSON.stringify(segments.map((segment) => segment[0][0])),
    JSON.stringify([0, 200, 400, 600, 800]),
  );
});

test('given a point at infinity, when the strategy is picked, then it draws parallel lines', () => {
  const atInfinity = rays.forPoint({ x: Infinity, y: 0 }, true, 0);
  const segments = atInfinity.segments(CANVAS, 8);

  assert.ok(segments.every((segment) => slopeOf(segment) === 0));
});

test('given a point, when its fan angles are asked, then each one is a drawn ray through it', () => {
  const point = { x: 1400, y: 250 };
  const angles = rays.fanAngles(point, CANVAS, 24);
  const segments = rays.fromPoint(point).segments(CANVAS, 24);

  assert.strictEqual(angles.length, 13);
  for (const [[startX, startY], [endX, endY]] of segments.filter(isNotCorner)) {
    const cross = (startX - point.x) * (endY - point.y) - (startY - point.y) * (endX - point.x);
    assert.ok(angles.some((angle) => Math.abs(Math.sin(angle - Math.atan2(startY - point.y, startX - point.x))) < 1e-9),
      `segment from ${startX},${startY} on no fan angle`);
    assert.ok(Math.abs(cross) < 1e-6 * CANVAS.width * CANVAS.width, 'segment through the point');
  }
});

test('given fan angles, when the nearest is asked, then half a turn is the same line and taken ones are skipped', () => {
  const angles = [0, Math.PI / 4, Math.PI / 2];

  assert.strictEqual(rays.nearestAngle(angles, Math.PI / 4 + 0.1), 1);
  assert.strictEqual(rays.nearestAngle(angles, Math.PI + 0.05), 0);
  assert.strictEqual(rays.nearestAngle(angles, Math.PI / 4, [1]), 0);
  assert.strictEqual(rays.nearestAngle([0], 0, [0]), -1);
});
