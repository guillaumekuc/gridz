// Panel values sent to the host, each run through update() then
// fetchFromPath(): the grid drawn and the values read back from it. Match and
// grab scenarios start from one of these grids, then add the user's paths or
// move one handle.
const canvases = [
  { width: 1920, height: 1080 },
  { width: 800, height: 1200 },
];
const rotations = [
  { rx: 90, ry: 45, rz: 0 },
  { rx: 60, ry: 30, rz: 15 },
  { rx: 120, ry: 135, rz: -40 },
  { rx: 0, ry: 0, rz: 0 },
  { rx: 180, ry: 90, rz: 90 },
  { rx: 75, ry: -90, rz: 180 },
  { rx: 89.996, ry: 0.004, rz: 0 },
];
const lenses = [
  { fovDeg: 90, fovAxis: 'h', rayCount: 72 },
  { fovDeg: 60, fovAxis: 'v', rayCount: 32 },
  { fovDeg: 120, fovAxis: 'k', rayCount: 108 },
];
// Rotations whose three vanishing points are all finite and off the center of vision.
const finiteRotations = [rotations[1], rotations[2], { rx: 70, ry: 60, rz: 5 }];
const grabMoves = [
  { handles: ['centerOfVision'], offset: [37, -21] },
  { handles: ['left'], offset: [-80, 40] },
  { handles: ['top'], offset: [30, -60] },
  { handles: ['right'], offset: [90, 35] },
  { handles: [], offset: [0, 0] },
  { handles: ['left', 'right'], offset: [10, 10] },
];
const matchInputs = ['threePoints', 'twoPoints', 'onePoint', 'sameSide'];

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function buildVars({ canvas, rotation, lens }) {
  return {
    cvx: canvas.width / 2,
    cvy: canvas.height / 2,
    fovDeg: lens.fovDeg,
    fovRad: toRadians(lens.fovDeg),
    fovAxis: lens.fovAxis,
    fLengthMm: 24,
    rxDeg: rotation.rx,
    rxRad: toRadians(rotation.rx),
    ryDeg: rotation.ry,
    ryRad: toRadians(rotation.ry),
    rzDeg: rotation.rz,
    rzRad: toRadians(rotation.rz),
  };
}

function buildScenario({ canvas, rotation, lens }) {
  return {
    kind: 'grid',
    canvas,
    rayCount: lens.rayCount,
    vars: buildVars({ canvas, rotation, lens }),
  };
}

function buildGridScenarios() {
  return canvases.flatMap((canvas) =>
    rotations.flatMap((rotation) =>
      lenses.map((lens) => buildScenario({ canvas, rotation, lens })),
    ),
  );
}

function buildGrabScenarios() {
  const canvas = canvases[0];
  const lens = lenses[0];

  return finiteRotations.flatMap((rotation) =>
    grabMoves.map((move) => ({
      ...buildScenario({ canvas, rotation, lens }),
      kind: 'grab',
      move,
    })),
  );
}

function buildMatchScenarios() {
  const canvas = canvases[1];
  const lens = lenses[1];

  return finiteRotations.flatMap((rotation) =>
    matchInputs.map((input) => ({
      ...buildScenario({ canvas, rotation, lens }),
      kind: 'match',
      input,
    })),
  );
}

function buildScenarios() {
  return [
    ...buildGridScenarios(),
    ...buildGrabScenarios(),
    ...buildMatchScenarios(),
  ];
}

module.exports = { buildScenarios };
