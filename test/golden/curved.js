// Curved grids (docs/05), which CEP does not draw, on the UXP host and on
// the Krita host (gridz-krita/src/curved.js over the CEP facade): given a
// curvature, the grid path holds the four handles, a lens and Bézier
// curves; read back, it gives the same camera and curvature, and a straight
// grid drawn after it reads back with none. On Krita also: Grab shows the
// curved handles, Persp. Match seeds from the grid at 0 % and comes out
// straight.
const assert = require('assert');
const hostCalls = require('./hostCalls.js');
const userPaths = require('./userPaths.js');
const { createUxpHost, createKritaHost } = require('./hosts.js');

const CANVAS = { width: 1600, height: 1200 };
const DEGREE = Math.PI / 180;
const HANDLE_COUNT = 4;
const RAY_COUNT = 32;

// Where the lens sits and how a Bézier point shows, per host.
const LAYOUTS = {
  UXP: {
    create: createUxpHost,
    lensCount: 1,
    subPaths: (host) => host.app.activeDocument.pathItems.find((pathItem) => pathItem.name === 'Gridz')
      .subPathItems.map((subPath) => subPath.pathPoints),
    isOneNode: (points) => points.length === 1,
    isBezier: (point) => point.leftDirection[0] !== point.anchor[0] || point.leftDirection[1] !== point.anchor[1],
  },
  Krita: {
    create: createKritaHost,
    lensCount: 2,
    subPaths: (host) => host.written('Gridz'),
    isOneNode: (points) => points.length === 1,
    isBezier: (point) => point.length === 6 && (point[2] !== point[0] || point[3] !== point[1]),
  },
};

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

async function drawAndRead(host, vars) {
  await host.run(hostCalls.setRayCount(RAY_COUNT));
  await host.run(hostCalls.receiveVars(vars));
  await host.run(hostCalls.drawGrid);
  await host.run(hostCalls.fetchFromPath);
}

function rounded(values) {
  return values.map((value) => (typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value));
}

async function checkCurved(layout, fovDeg, curvature) {
  const host = layout.create(CANVAS);
  await drawAndRead(host, varsOf(fovDeg, curvature));
  const subPaths = layout.subPaths(host);
  const raysFrom = HANDLE_COUNT + layout.lensCount;
  assert.ok(subPaths.slice(0, raysFrom).every(layout.isOneNode), 'handles and lens one node each');
  assert.ok(subPaths.length > raysFrom + RAY_COUNT, `only ${subPaths.length} sub paths`);
  assert.ok(subPaths.slice(raysFrom).some((points) => points.some(layout.isBezier)), 'no Bézier handles');
  assert.deepStrictEqual(rounded(lastCamera(host).slice(0, 7)), [800, 600, fovDeg, 20, 35, 10, 'h'],
    `${host.name}: camera at ${curvature} %`);
  assert.strictEqual(lastCamera(host)[9], curvature, 'curvature read back');

  await drawAndRead(host, varsOf(90, 0));
  assert.strictEqual(lastCamera(host).length, 9, 'a straight grid reads back with no curvature');
}

// Grab's path holds the grid's curved handles; left alone, nothing changes.
async function checkKritaGrab() {
  const host = createKritaHost(CANVAS);
  await drawAndRead(host, varsOf(140, 50));
  await host.run(hostCalls.grabInit);
  const grid = host.written('Gridz').slice(0, HANDLE_COUNT);
  const grab = host.written('grab [Gridz]');
  grab.forEach((points, index) => points[0].slice(0, 2).forEach((value, coordinate) =>
    assert.ok(Math.abs(value - grid[index][0][coordinate]) < 1e-6, `grab handle ${index} on the grid's`)));
  await host.run(hostCalls.grab);
  const exits = host.recorded.events.filter((event) => event.type === 'grabExit');
  assert.deepStrictEqual(exits[exits.length - 1].data, true, 'unmoved grab ends without change');
}

// Guides seeded from the grid at 0 % (same focal distance R) give that
// straight camera back, and the grid comes out straight.
async function checkKritaMatch() {
  const host = createKritaHost(CANVAS);
  const fovDeg = 140;
  const curvature = 50;
  await drawAndRead(host, varsOf(fovDeg, curvature));
  const curveK = 1 - curvature / 100;
  const radius = (CANVAS.width / 2) / (Math.tan(curveK * fovDeg * DEGREE / 2) / curveK);
  const straightFov = 2 * Math.atan((CANVAS.width / 2) / radius) / DEGREE;
  await host.run('Gridz.showGuides(3, "orthocenter");');
  const answer = await host.run('Gridz.perspectiveMatch("orthocenter");');
  const camera = String(answer).split('|')[2].split(',');
  // The answer carries whole degrees.
  assert.ok(Math.abs(Number(camera[2]) - straightFov) <= 0.5, `matched fov ${camera[2]}, expected ${straightFov}`);
  await host.run(hostCalls.fetchFromPath);
  assert.strictEqual(lastCamera(host).length, 9, 'matched grid straight');
  assert.ok(host.written('Gridz').slice(HANDLE_COUNT).every((points) => points.length > 1), 'no lens after Match');
}

// Print names its group with the panel's field of view and curvature (0 on a
// straight grid); after a crop the group's name says what the panel shows. A
// group printed by an earlier version keeps its form of name.
async function checkKritaPrintedNames() {
  const host = createKritaHost(CANVAS);
  await drawAndRead(host, varsOf(90, 0));
  await host.run('Gridz.printGrid();');
  await drawAndRead(host, varsOf(220, 60));
  await host.run('Gridz.printGrid();');
  assert.deepStrictEqual(host.prints, [
    { layerLabel: '[20, 35, 10]', groupName: 'Gridz [0, 0, 90, h, 0]' },
    { layerLabel: '[20, 35, 10]', groupName: 'Gridz [0, 0, 220, h, 60]' },
  ]);

  const group = host.addGroup('Gridz [0, 0, 220, h, 60]');
  const earlier = host.addGroup('Perspective [0, 0, 90, h]');
  userPaths.cropDocument(host.app, { left: 200, top: 0, width: 1000, height: CANVAS.height });
  const camera = (await host.run("Gridz.reframe('crop', 0)")).split(',').map(Number);
  assert.ok(Math.round(camera[2]) < 220, 'narrower canvas, narrower field of view');
  assert.strictEqual(group.name, `Gridz [20, 0, ${Math.round(camera[2])}, h, 60]`);
  const straightFov = Math.round(2 * Math.atan(500 / (CANVAS.width / 2)) / DEGREE);
  assert.strictEqual(earlier.name, `Perspective [20, 0, ${straightFov}, h]`);
}

async function main() {
  for (const name of Object.keys(LAYOUTS)) {
    console.log(`golden (${name} curved grid):`);
    await checkCurved(LAYOUTS[name], 140, 50);
    await checkCurved(LAYOUTS[name], 220, 60);
    await checkCurved(LAYOUTS[name], 100, 20);
    console.log('golden: curved grid drawn with its lens and read back, straight again after');
  }
  await checkKritaGrab();
  console.log('golden: Krita Grab on a curved grid shows its handles');
  await checkKritaMatch();
  console.log('golden: Krita Persp. Match on a curved grid seeds at 0 % and comes out straight');
  await checkKritaPrintedNames();
  console.log('golden: Krita printed grids named with the curvature, names follow a crop');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
