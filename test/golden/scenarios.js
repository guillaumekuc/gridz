// Panel values sent to the host, each run through update() then
// fetchFromPath(): the grid drawn and the values read back from it.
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

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function buildScenarios() {
  const scenarios = [];
  for (const canvas of canvases) {
    for (const rotation of rotations) {
      for (const lens of lenses) {
        scenarios.push(buildScenario({ canvas, rotation, lens }));
      }
    }
  }

  return scenarios;
}

function buildScenario({ canvas, rotation, lens }) {
  return {
    canvas,
    rayCount: lens.rayCount,
    vars: {
      fx: canvas.width / 2,
      fy: canvas.height / 2,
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
    },
  };
}

module.exports = { buildScenarios };
