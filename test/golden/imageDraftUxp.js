// The UXP host's drafts over the image layer (Imaging API): while a value
// is scrubbed only the layer's pixels change, the grid path stays as the
// last full grid left it; the update at release redraws the path for the
// new camera. Without the image layer a draft still redraws the path.
// Persp. Match hides the live grid's layer and previews in a layer of its own.
const assert = require('assert');
const hostCalls = require('./hostCalls.js');
const uxpStub = require('./uxpStub.js');
const { createBridge } = require('../../com.guillaumekuc.gridz-uxp/host/bridge.js');

const CANVAS = { width: 400, height: 300 };
const DEGREE = Math.PI / 180;

function varsOf(ryDeg) {
  return {
    cvx: 200, cvy: 150, fovDeg: 90, fovRad: 90 * DEGREE, fovAxis: 'h', fLengthMm: 24,
    rxDeg: 10, rxRad: 10 * DEGREE, ryDeg, ryRad: ryDeg * DEGREE, rzDeg: 0, rzRad: 0,
  };
}

// The stub with RGB mode, pixel layers and imaging: records each putPixels.
function addImaging(stub) {
  const document = stub.app.activeDocument;
  const writes = [];
  let nextLayerId = 100;
  document.mode = uxpStub.constants.DocumentMode.RGB;
  document.createLayer = async ({ name }) => {
    const layer = {
      id: nextLayerId++, name, kind: uxpStub.constants.LayerKind.NORMAL, visible: true, allLocked: false,
      move() {},
      delete() {
        document.layers.splice(document.layers.indexOf(layer), 1);
      },
    };
    document.layers.unshift(layer);

    return layer;
  };
  stub.photoshopModule.imaging = {
    createImageDataFromBuffer: async (pixels) => ({ pixels, dispose() {} }),
    putPixels: async ({ layerID }) => {
      writes.push(layerID);
    },
  };

  return writes;
}

function createHost(withImaging) {
  const stub = uxpStub.createUxpStub(CANVAS);
  const writes = withImaging ? addImaging(stub) : [];
  const bridge = createBridge(stub.photoshopModule);
  stub.addHistory();
  const run = (code) => new Function('Gridz', `return ${code}`)(new Proxy({}, {
    get: (target, name) => (...args) => bridge.call(name, ...args),
  }));

  return { stub, writes, run };
}

function gridPathAdds(stub) {
  return stub.recorded.paths.filter((path) => path.name === 'Gridz');
}

async function scrub(host) {
  for (const ryDeg of [25, 30, 35]) {
    await host.run(hostCalls.receiveVars(varsOf(ryDeg)));
    await host.run(hostCalls.draft);
  }
  await host.run(hostCalls.update);
}

async function checkImageDrafts() {
  const host = createHost(true);
  await host.run(hostCalls.setRayCount(32));
  await host.run(hostCalls.receiveVars(varsOf(20)));
  await host.run('Gridz.getCanvas()');
  await host.run('Gridz.generate()');
  const pathsBefore = gridPathAdds(host.stub).length;
  const writesBefore = host.writes.length;
  await scrub(host);
  assert.strictEqual(host.writes.length - writesBefore, 4, 'one image write per draft and one at release');
  assert.strictEqual(gridPathAdds(host.stub).length - pathsBefore, 1, 'the path redrawn at release only');
  const handles = gridPathAdds(host.stub).pop().subPaths;
  assert.strictEqual(handles.length, 4, 'image mode: the path holds the four handles only');
}

async function checkPathDrafts() {
  const host = createHost(false);
  await host.run(hostCalls.setRayCount(32));
  await host.run(hostCalls.receiveVars(varsOf(20)));
  await host.run('Gridz.getCanvas()');
  await host.run('Gridz.generate()');
  const pathsBefore = gridPathAdds(host.stub).length;
  await scrub(host);
  assert.strictEqual(gridPathAdds(host.stub).length - pathsBefore, 4, 'no image layer: each draft redraws the path');
}

function layerNamed(stub, name) {
  return stub.app.activeDocument.layers.find((layer) => layer.name === name);
}

async function checkMatchPreview() {
  const host = createHost(true);
  await host.run(hostCalls.setRayCount(32));
  await host.run(hostCalls.receiveVars(varsOf(20)));
  await host.run('Gridz.getCanvas()');
  await host.run('Gridz.generate()');
  await host.run('Gridz.showGuides(2, "canvas")');
  assert.strictEqual(layerNamed(host.stub, 'Gridz grid').visible, false, 'the live grid hidden behind the guides');
  const answer = await host.run('Gridz.matchPreview("canvas")');
  assert.ok(String(answer).split('|')[2], 'the seeded guides solve');
  const preview = layerNamed(host.stub, 'preview [Gridz] grid');
  assert.ok(preview, 'the preview drawn in its own image layer');
  assert.ok(host.writes.includes(preview.id), 'the preview written as pixels');
  assert.ok(!host.stub.recorded.paths.some((path) => path.name === 'preview [Gridz]'), 'no preview path');
  assert.strictEqual(preview.visible, false, 'guides view: the preview hidden');
  await host.run('Gridz.showMatchPath("preview")');
  assert.strictEqual(preview.visible, true, 'preview view: the preview shown');
  assert.strictEqual(layerNamed(host.stub, 'Gridz grid').visible, false, 'the live grid still hidden');
  await host.run('Gridz.perspectiveMatch("canvas")');
  assert.strictEqual(layerNamed(host.stub, 'preview [Gridz] grid'), undefined, 'Match deletes the preview layer');
  await host.run('Gridz.revealGrid()');
  assert.strictEqual(layerNamed(host.stub, 'Gridz grid').visible, true, 'the grid shown again after Match');
}

async function main() {
  console.log('golden (UXP image drafts):');
  await checkImageDrafts();
  await checkPathDrafts();
  await checkMatchPreview();
  console.log('golden: drafts over the image layer leave the path to the update at release; Persp. Match previews in its own layer, the grid hidden');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
