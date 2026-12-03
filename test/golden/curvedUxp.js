// The UXP host's curved grid (docs/05), which CEP does not draw: given a
// curvature, the grid path holds the four handles, a lens sub path and
// Bézier curves; read back, it gives the same camera and curvature, and a
// straight grid drawn after it reads back with none.
const assert = require('assert');
const hostCalls = require('./hostCalls.js');
const { createUxpHost } = require('./hosts.js');

const CANVAS = { width: 1600, height: 1200 };
const DEGREE = Math.PI / 180;
const HANDLE_COUNT = 4;

function varsOf(fovDeg, curvature) {
  return {
    cvx: 800, cvy: 600, fovDeg, fovRad: fovDeg * DEGREE, fovAxis: 'h', fLengthMm: 24,
    rxDeg: 20, rxRad: 20 * DEGREE, ryDeg: 35, ryRad: 35 * DEGREE, rzDeg: 10, rzRad: 10 * DEGREE,
    curvature,
  };
}

function lastCamera(host) {
  const events = host.recorded.events.filter((event) => event.type === 'varArray');

  return events[events.length - 1].data;
}

function gridPath(host) {
  return host.app.activeDocument.pathItems.find((pathItem) => pathItem.name === 'Gridz');
}

async function drawAndRead(host, vars) {
  await host.run(hostCalls.setRayCount(32));
  await host.run(hostCalls.receiveVars(vars));
  await host.run(hostCalls.drawGrid);
  await host.run(hostCalls.fetchFromPath);
}

async function checkCurved(fovDeg, curvature) {
  const host = createUxpHost(CANVAS);
  await drawAndRead(host, varsOf(fovDeg, curvature));
  const subPaths = gridPath(host).subPathItems;
  assert.strictEqual(subPaths[HANDLE_COUNT].pathPoints.length, 1, 'lens sub path');
  assert.ok(subPaths.length > HANDLE_COUNT + 32, `only ${subPaths.length} sub paths`);
  assert.ok(subPaths.slice(HANDLE_COUNT + 1).some((subPath) => subPath.pathPoints.some((point) =>
    point.leftDirection[0] !== point.anchor[0] || point.leftDirection[1] !== point.anchor[1])), 'no Bézier handles');
  assert.deepStrictEqual(lastCamera(host).slice(0, 7), [800, 600, fovDeg, 20, 35, 10, 'h'], `camera at ${curvature} %`);
  assert.strictEqual(lastCamera(host)[9], curvature, 'curvature read back');

  await drawAndRead(host, varsOf(90, 0));
  assert.strictEqual(lastCamera(host).length, 9, 'a straight grid reads back with no curvature');
}

async function main() {
  console.log('golden (UXP curved grid):');
  await checkCurved(140, 50);
  await checkCurved(220, 60);
  await checkCurved(100, 20);
  console.log('golden: curved grid drawn with its lens and read back, straight again after');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
