// The grid as an image layer (UXP, Imaging API): the rasterizer draws clipped
// anti-aliased lines; with `imaging` the host draws the rays into a locked
// layer on top, the path keeps only the controls (handles, lens), Print
// copies the layer, Hide/Show/Delete follow it; without it nothing changes
// (the golden checks run that case).
const test = require('node:test');
const assert = require('assert');
const { rasterize, clipSegment, LINE_ALPHA } = require('../../com.guillaumekuc.gridz-uxp/host/gridImage.js');
const { createBridge } = require('../../com.guillaumekuc.gridz-uxp/host/bridge.js');
const uxpStub = require('../golden/uxpStub.js');

// A printed grid's name: its number, then the rotations generate() sets.
const PRINTED_NAME = /^Gridz \d+ \[10,30,0\]$/;
const WIDTH = 40;
const HEIGHT = 30;

function alphaAt(pixels, column, row) {
  return pixels[(row * WIDTH + column) * 4 + 3];
}

function paintedCount(pixels) {
  let count = 0;
  for (let index = 3; index < pixels.length; index += 4) {
    count += pixels[index] > 0 ? 1 : 0;
  }

  return count;
}

test('given a horizontal line on a pixel row, when rasterized, then that row is painted and the next is not', () => {
  const pixels = rasterize([[[0, 10.5], [WIDTH, 10.5]]], WIDTH, HEIGHT);
  assert.strictEqual(pixels.length, WIDTH * HEIGHT * 4);
  assert.strictEqual(alphaAt(pixels, 20, 10), LINE_ALPHA);
  assert.strictEqual(alphaAt(pixels, 20, 12), 0);
});

test('given a ray from a point far outside, when clipped, then only its part inside the canvas is kept', () => {
  const clipped = clipSegment([-1000, 15, 1000, 15], WIDTH, HEIGHT);
  assert.deepStrictEqual(clipped.map(Math.round), [0, 15, WIDTH, 15]);
  assert.strictEqual(clipSegment([-100, -5, 100, -5], WIDTH, HEIGHT), null);
});

test('given a steep diagonal, when rasterized, then about one pixel per row is painted, none outside', () => {
  const pixels = rasterize([[[5, -50], [25, 80]]], WIDTH, HEIGHT);
  const count = paintedCount(pixels);
  assert.ok(count >= HEIGHT && count <= HEIGHT * 2 + 2, `${count} pixels painted`);
});

// The UXP stub with a fake Imaging API and pixel layers.
function imagingHost() {
  const stub = uxpStub.createUxpStub({ width: WIDTH, height: HEIGHT });
  const document = stub.app.activeDocument;
  const userLayer = { name: 'Paint', selected: true, kind: 'pixel', opacity: 100, move() {} };
  const puts = [];
  document.mode = uxpStub.constants.DocumentMode.RGB;
  document.layers.push(userLayer);
  document.activeLayers = [userLayer];
  function pixelLayer(fields) {
    const layer = { kind: 'pixel', visible: true, selected: true, allLocked: false, opacity: 100, ...fields };
    layer.move = (target) => {
      document.layers.splice(document.layers.indexOf(layer), 1);
      (target && target.layers ? target.layers : document.layers).unshift(layer);
    };
    layer.delete = () => document.layers.splice(document.layers.indexOf(layer), 1);
    layer.duplicate = async () => {
      const copy = pixelLayer({ ...layer, id: layer.id + 100, name: layer.name + ' copy' });
      document.layers.unshift(copy);

      return copy;
    };

    return layer;
  }
  document.createLayer = async ({ name }) => {
    const layer = pixelLayer({ id: 7, name });
    document.layers.push(layer);
    userLayer.selected = false;

    return layer;
  };
  stub.photoshopModule.imaging = {
    createImageDataFromBuffer: async (pixels, options) => ({ pixels, options, dispose() {} }),
    putPixels: async (options) => puts.push({ ...options, isLocked: document.layers[0].allLocked }),
  };

  return { stub, document, userLayer, puts, bridge: createBridge(stub.photoshopModule) };
}

async function generate(bridge, curvature) {
  await bridge.call('receiveVars', { cvx: WIDTH / 2, cvy: HEIGHT / 2, fovDeg: 90, fovRad: Math.PI / 2,
    fovAxis: 'h', fLengthMm: 24, rxDeg: 10, rxRad: 0.17, ryDeg: 30, ryRad: 0.52, rzDeg: 0, rzRad: 0,
    curvature: curvature || 0 });
  await bridge.call('getCanvas');
  await bridge.call('construct');
}

test('given the Imaging API, when the grid is generated, then its rays fill a locked layer on top and the path keeps the handles', async () => {
  const host = imagingHost();
  await generate(host.bridge);
  const layer = host.document.layers[0];
  assert.strictEqual(layer.name, 'Gridz grid');
  assert.strictEqual(layer.allLocked, true);
  assert.strictEqual(host.puts.length, 1);
  assert.strictEqual(host.puts[0].isLocked, false, 'unlocked while written');
  assert.strictEqual(host.puts[0].imageData.pixels.length, WIDTH * HEIGHT * 4);
  assert.ok(paintedCount(host.puts[0].imageData.pixels) > 0, 'rays drawn');
  assert.strictEqual(gridPath(host).subPathItems.length, 4, 'the path keeps the four handles, no rays');
  assert.strictEqual(host.userLayer.selected, true, "the user's layer stays selected");
  await generate(host.bridge);
  assert.strictEqual(host.document.layers.filter((each) => each.name === 'Gridz grid').length, 1, 'one layer, rewritten');
});

function gridPath(host) {
  return host.document.pathItems.find((item) => item.name === 'Gridz');
}

test('given a curved image grid, when generated, then the path keeps the handles and the lens', async () => {
  const host = imagingHost();
  await generate(host.bridge, 60);
  const subPaths = gridPath(host).subPathItems;
  assert.strictEqual(subPaths.length, 5);
  assert.strictEqual(subPaths[4].pathPoints.length, 1, 'the lens: one point');
});

test('given a hidden image grid, when printed, then a locked visible copy of its layer goes in the camera group', async () => {
  const host = imagingHost();
  await generate(host.bridge);
  await host.bridge.call('hideGrid');
  const pathCount = host.stub.recorded.paths.length;
  await host.bridge.call('printGrid');
  const group = host.document.layers.find((layer) => layer.kind === 'group');
  assert.ok(group && group.name.startsWith('Perspective ['), 'the camera group');
  const printed = group.layers[0];
  assert.match(printed.name, PRINTED_NAME);
  assert.deepStrictEqual([printed.kind, printed.visible, printed.allLocked, printed.opacity], ['pixel', true, true, 30]);
  assert.strictEqual(host.stub.recorded.paths.length, pathCount, 'no path drawn');
  assert.strictEqual(host.document.layers[0].name, 'Gridz grid', 'the live grid stays on top');
});

test('given an image grid, when hidden, shown and deleted, then the layer follows', async () => {
  const host = imagingHost();
  await generate(host.bridge);
  const layer = host.document.layers[0];
  await host.bridge.call('hideGrid');
  assert.strictEqual(layer.visible, false);
  await host.bridge.call('revealGrid');
  assert.strictEqual(layer.visible, true);
  await host.bridge.call('deleteGrid');
  assert.ok(!host.document.layers.includes(layer));
});
