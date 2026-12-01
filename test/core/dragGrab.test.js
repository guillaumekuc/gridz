// Given a drag from the Drag grab button, when turned into rotations, then
// along the horizon turns ry, across it turns rx, rz stays, locks hold.
// Given a drag around the ring, then rz turns by the angle the mouse turned.
const test = require('node:test');
const assert = require('assert');
const fileSystem = require('fs');
const path = require('path');
const virtualMachine = require('vm');

const source = fileSystem.readFileSync(
  path.join(__dirname, '..', '..', 'com.guillaumekuc.gridz', 'Client', 'js', 'dragGrab.js'), 'utf8');
const context = virtualMachine.createContext({});
virtualMachine.runInContext(source, context);
const { rotationAfterDrag, angleStep, rollAfterDrag } = context.GridzPanel.dragGrab;
const NO_LOCKS = { x: false, y: false };
const level = { rx: 20, ry: 40, rz: 0 };

test('given a level grid, when dragged right, then only ry grows', () => {
  const next = rotationAfterDrag(level, { x: 40, y: 0 }, false, NO_LOCKS);
  assert.deepStrictEqual([next.rx, next.ry], [20, 50]);
});

test('given a level grid, when dragged down, then only rx grows (the horizon goes down)', () => {
  const next = rotationAfterDrag(level, { x: 0, y: 40 }, false, NO_LOCKS);
  assert.deepStrictEqual([next.rx, next.ry], [30, 40]);
});

test('given a rolled grid, when dragged along its horizon, then only ry changes', () => {
  const rolled = { rx: 20, ry: 40, rz: 30 };
  const along = { x: 40 * Math.cos(Math.PI / 6), y: 40 * Math.sin(Math.PI / 6) };
  const next = rotationAfterDrag(rolled, along, false, NO_LOCKS);
  assert.ok(Math.abs(next.rx - 20) < 1e-9 && Math.abs(next.ry - 50) < 1e-9);
});

test('given Shift, when dragged, then the turn is five times smaller', () => {
  assert.strictEqual(rotationAfterDrag(level, { x: 40, y: 0 }, true, NO_LOCKS).ry, 42);
});

test('given a locked rx, when dragged diagonally, then rx stays', () => {
  const next = rotationAfterDrag(level, { x: 40, y: 40 }, false, { x: true, y: false });
  assert.deepStrictEqual([next.rx, next.ry], [20, 50]);
});

test('given a turn past a half turn, when dragged, then it wraps into ±180', () => {
  assert.strictEqual(rotationAfterDrag({ rx: 0, ry: 170, rz: 0 }, { x: 80, y: 0 }, false, NO_LOCKS).ry, -170);
});

const center = { x: 0, y: 0 };

test('given the ring, when the mouse goes a quarter turn clockwise on screen, then the step is +90', () => {
  assert.strictEqual(angleStep(center, { x: 10, y: 0 }, { x: 0, y: 10 }), 90);
});

test('given the ring, when the mouse crosses the left side, then the step stays small, not a full turn', () => {
  const step = angleStep(center, { x: -10, y: -1 }, { x: -10, y: 1 });
  assert.ok(step < 0 && step > -20);
});

test('given a roll, when turned past a half turn, then rz wraps into ±180', () => {
  assert.strictEqual(rollAfterDrag(170, 30, false), -160);
});

test('given Shift, when rolled, then the turn is five times smaller', () => {
  assert.strictEqual(rollAfterDrag(10, 50, true), 20);
});
