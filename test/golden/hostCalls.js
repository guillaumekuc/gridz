// What the panel sends to the host, as evalScript strings. Kept in one place:
// renaming a host entry point changes only this file.
function setRayCount(rayCount) {
  return `Gridz.setRayCount(${rayCount})`;
}

function receiveVars(vars) {
  return `Gridz.receiveVars(${JSON.stringify(vars)})`;
}

module.exports = {
  setRayCount,
  receiveVars,
  drawGrid: 'Gridz.getCanvas(); Gridz.construct();',
  draft: 'Gridz.draft();',
  update: 'Gridz.update();',
  fetchFromPath: 'Gridz.fetchFromPath();',
  grabInit: 'Gridz.grabInit();',
  grab: 'Gridz.grab();',
  perspectiveMatch: 'Gridz.perspectiveMatch();',
};
