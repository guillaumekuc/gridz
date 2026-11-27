// What the panel sends to the host, as evalScript strings. Kept in one place:
// renaming a host entry point changes only this file.
function setRayCount(rayCount) {
  return `maxNumberOfRays=${rayCount}`;
}

function receiveVars(vars) {
  return `receiveVars(${JSON.stringify(vars)})`;
}

module.exports = {
  setRayCount,
  receiveVars,
  drawGrid: 'getCanvas(); update();',
  fetchFromPath: 'fetchFromPath();',
  grabInit: 'grabInit();',
  grab: 'calculatePointCoordinates(); grab();',
  perspectiveMatch: 'perspectiveMatch();',
};
