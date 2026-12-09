// Persp. Match on a curved grid (UXP): it works on straight lines, so the
// guides are seeded from the grid's camera at Curvature 0 % (the same focal
// distance), and Match draws the grid straight.
const test = require('node:test');
const assert = require('assert');
const { createBridge } = require('../../com.guillaumekuc.gridz-uxp/host/bridge.js');
const uxpStub = require('../golden/uxpStub.js');
const { createCurvedGrid } = require('../../com.guillaumekuc.gridz-uxp/host/curvedGrid.js');
const { loadCore } = require('./loadCore.js');

const curvedGrid = createCurvedGrid(loadCore(), { PATH_NAMES: {} });

const CANVAS = { width: 1200, height: 800 };
const FOV_DEG = 140;
const CURVATURE = 60;
const toRadians = (degrees) => degrees * Math.PI / 180;

async function curvedHost() {
  const stub = uxpStub.createUxpStub({ ...CANVAS });
  const bridge = createBridge(stub.photoshopModule);
  await bridge.call('receiveVars', { cvx: 650, cvy: 380, fovDeg: FOV_DEG, fovRad: toRadians(FOV_DEG),
    fovAxis: 'h', fLengthMm: 10, rxDeg: 12, rxRad: toRadians(12), ryDeg: 35, ryRad: toRadians(35),
    rzDeg: 5, rzRad: toRadians(5), curvature: CURVATURE });
  await bridge.call('getCanvas');
  await bridge.call('construct');

  return { stub, bridge, document: stub.app.activeDocument };
}

test('given a straight grid, when its field of view is taken at 0 %, then it is unchanged', () => {
  assert.strictEqual(curvedGrid.straightFov(toRadians(70), 600, 1), toRadians(70));
});

test('given a curved grid past 180°, when its field of view is taken at 0 %, then it is under 180°, same focal distance', () => {
  const straight = curvedGrid.straightFov(toRadians(220), 600, 1 - CURVATURE / 100);
  assert.ok(straight > 0 && straight < Math.PI, `${straight} rad`);
});

test('given a curved grid, when Persp. Match opens and validates, then the guides are seeded and the grid comes out straight', async () => {
  const host = await curvedHost();
  await host.bridge.call('showGuides', 3, 'auto');
  assert.ok(host.document.pathItems.some((item) => item.name === 'guides 3VP [Gridz]'), 'the guides are seeded');
  const answer = await host.bridge.call('perspectiveMatch', 'auto');
  const camera = answer.split('|')[2].split(',');
  assert.strictEqual(camera.length, 9, `a straight camera, no curvature (${answer})`);
  const expectedFov = curvedGrid.straightFov(toRadians(FOV_DEG), CANVAS.width / 2, 1 - CURVATURE / 100);
  assert.ok(Math.abs(Number(camera[2]) - expectedFov * 180 / Math.PI) < 0.5,
    `the field of view at 0 %: ${camera[2]}° for ${(expectedFov * 180 / Math.PI).toFixed(2)}°`);
  const lens = host.document.pathItems.find((item) => item.name === 'Gridz').subPathItems[4];
  assert.ok(!lens || lens.pathPoints.length !== 1, 'no lens point: the grid is straight');
});
