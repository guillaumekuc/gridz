// The grid path's frame reference (UXP): the center of vision's left handle
// points up, a set length. Photoshop turns and scales it with the document,
// so reframe('frame'), which the panel's watcher sends without knowing what
// changed the canvas, finds the same camera as the event it stands for.
const test = require('node:test');
const assert = require('assert');
const { createBridge } = require('../../com.guillaumekuc.gridz-uxp/host/bridge.js');
const uxpStub = require('../golden/uxpStub.js');

const CANVAS = { width: 1200, height: 800 };

async function generatedHost() {
  const stub = uxpStub.createUxpStub({ ...CANVAS });
  const bridge = createBridge(stub.photoshopModule);
  await bridge.call('receiveVars', { cvx: 700, cvy: 350, fovDeg: 70, fovRad: 70 * Math.PI / 180,
    fovAxis: 'h', fLengthMm: 30, rxDeg: 12, rxRad: 12 * Math.PI / 180, ryDeg: 35, ryRad: 35 * Math.PI / 180,
    rzDeg: 5, rzRad: 5 * Math.PI / 180 });
  await bridge.call('getCanvas');
  await bridge.call('construct');

  return { stub, bridge, document: stub.app.activeDocument };
}

// Every point of every path moved by map([x, y]), the canvas resized: what
// Photoshop does to the paths on a crop, resize or rotation.
function transformDocument(document, map, size) {
  document.pathItems.forEach((pathItem) => pathItem.subPathItems.forEach((subPath) =>
    subPath.pathPoints.forEach((point) => {
      point.anchor = map(point.anchor);
      point.leftDirection = map(point.leftDirection);
      point.rightDirection = map(point.rightDirection);
    })));
  document.width = size.width;
  document.height = size.height;
}

const CHANGES = {
  'rotation 90° clockwise': {
    map: ([across, down]) => [CANVAS.height - down, across],
    size: { width: CANVAS.height, height: CANVAS.width },
    event: ['rotate', 90],
  },
  'crop': {
    map: ([across, down]) => [across - 150, down - 100],
    size: { width: 900, height: 600 },
    event: ['crop', 0],
  },
  'image size halved': {
    map: ([across, down]) => [across / 2, down / 2],
    size: { width: CANVAS.width / 2, height: CANVAS.height / 2 },
    event: ['imageSize', 0],
  },
};

function rounded(values) {
  return String(values).split(',').map((value) => (isNaN(Number(value)) ? value : Number(value).toFixed(2)));
}

Object.entries(CHANGES).forEach(([name, change]) => {
  test(`given a ${name}, when reframed as a watched 'frame' change, then the camera is the event's`, async () => {
    const byEvent = await generatedHost();
    const byFrame = await generatedHost();
    [byEvent, byFrame].forEach((host) => transformDocument(host.document, change.map, change.size));
    const expected = await byEvent.bridge.call('reframe', ...change.event);
    const actual = await byFrame.bridge.call('reframe', 'frame', 0);
    assert.ok(expected, 'the event reframes');
    assert.deepStrictEqual(rounded(actual), rounded(expected));
  });
});

test('given a step that moved no frame, when reframed as a watched change, then nothing changes', async () => {
  const host = await generatedHost();
  assert.strictEqual(await host.bridge.call('reframe', 'frame', 0), '');
});

test('given a reframed grid, when redrawn, then its frame reference is up again', async () => {
  const host = await generatedHost();
  transformDocument(host.document, CHANGES['rotation 90° clockwise'].map, CHANGES['rotation 90° clockwise'].size);
  await host.bridge.call('reframe', 'frame', 0);
  assert.strictEqual(await host.bridge.call('reframe', 'frame', 0), '', 'no second turn');
});
