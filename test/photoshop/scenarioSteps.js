// Turns each golden scenario into the steps Photoshop replays (host calls and
// the user's pen-tool paths) and the state it must end in. Both come from the
// Node stub running the same host script: the stub's output is the golden.
const virtualMachine = require('vm');
const photoshopStub = require('../golden/photoshopStub.js');
const hostCalls = require('../golden/hostCalls.js');
const userPaths = require('../golden/userPaths.js');

const GRAB_PATH = 'grab [Gridz]';
const GRID_PATH = 'Gridz';

function call(code) {
  return { call: code };
}

function drawSteps(scenario) {
  return [
    call(hostCalls.setRayCount(scenario.rayCount)),
    call(hostCalls.receiveVars(scenario.vars)),
    call(hostCalls.drawGrid),
  ];
}

function anchorsOf(pathItem) {
  return pathItem.subPathItems.map((subPath) =>
    subPath.pathPoints.map(photoshopStub.pointCoordinates),
  );
}

// Gridz 1.x wrote a handle at infinity as ±Infinity, not as a direction.
function legacyPoint(point) {
  if (point.length === 2) {
    return point;
  }

  const [anchorX, anchorY, handleX, handleY] = point;
  const atInfinity = (offset, anchor) => (offset === 0 ? anchor : Math.sign(offset) * Infinity);

  return [atInfinity(handleX - anchorX, anchorX), atInfinity(handleY - anchorY, anchorY)];
}

// Each step runs in the stub as it is collected, so later steps see the
// paths earlier ones drew.
function runSteps(steps, context) {
  for (const step of steps) {
    virtualMachine.runInContext(step.call, context);
  }

  return steps;
}

function grabUserSteps(scenario, stub) {
  const document = stub.globals.app.activeDocument;
  userPaths.moveGrabHandles(stub.globals.app, scenario.move);

  return [{ path: GRAB_PATH, subPaths: anchorsOf(document.pathItems.getByName(GRAB_PATH)) }];
}

function matchUserSteps(scenario, stub) {
  const recordedBefore = stub.recorded.paths.length;
  userPaths.addMatchPaths(stub.globals.app, scenario.input);

  return stub.recorded.paths
    .slice(recordedBefore)
    .map((drawn) => ({ path: drawn.name, subPaths: drawn.subPaths }));
}

// A Gridz path saved by Gridz 1.x: the same points plus a fifth, bVP. Its
// value does not matter to 2.0, which must read the path and ignore it; here
// it is tVP mirrored through the center of vision.
function legacyGridSteps(stub) {
  const grid = stub.globals.app.activeDocument.pathItems.getByName(GRID_PATH);
  const subPaths = anchorsOf(grid).map((points) => points.map(legacyPoint));
  const [centerOfVision] = subPaths[0];
  const [top] = subPaths[2];
  const bottom = [2 * centerOfVision[0] - top[0], 2 * centerOfVision[1] - top[1]];
  const legacy = [...subPaths, [bottom]];
  grid.remove();
  stub.globals.app.activeDocument.pathItems.add(
    GRID_PATH,
    legacy.map((anchors) => ({ entireSubPath: anchors.map((anchor) => ({ anchor })) })),
  );

  return [{ path: GRID_PATH, subPaths: legacy }];
}

const builders = {
  grid: (scenario, context) =>
    runSteps([...drawSteps(scenario), call(hostCalls.fetchFromPath)], context),
  grab: (scenario, context, stub) => [
    ...runSteps([...drawSteps(scenario), call(hostCalls.grabInit)], context),
    ...grabUserSteps(scenario, stub),
    ...runSteps([call(hostCalls.receiveVars(scenario.vars)), call(hostCalls.grab)], context),
  ],
  // Read the camera back from the 1.x path, then draw the grid from it.
  legacy: (scenario, context, stub) => [
    ...runSteps(drawSteps(scenario), context),
    ...legacyGridSteps(stub),
    ...runSteps([call(hostCalls.fetchFromPath), call(hostCalls.drawGrid)], context),
  ],
  match: (scenario, context, stub) => [
    ...runSteps(drawSteps(scenario), context),
    ...matchUserSteps(scenario, stub),
    ...runSteps([call(hostCalls.perspectiveMatch)], context),
  ],
};

// The paths still in the document at the end, by name, as Photoshop lists them.
function finalPaths(stub) {
  const pathItems = stub.globals.app.activeDocument.pathItems;
  const names = [...new Set(stub.recorded.paths.map((drawn) => drawn.name))];

  return names
    .filter((name) => {
      try {
        pathItems.getByName(name);
        return true;
      } catch {
        return false;
      }
    })
    .map((name) => ({ name, subPaths: anchorsOf(pathItems.getByName(name)) }));
}

function buildScenario(scenario, source, index) {
  const stub = photoshopStub.createPhotoshopStub(scenario.canvas);
  const context = virtualMachine.createContext(stub.globals);
  virtualMachine.runInContext(source, context);
  const steps = builders[scenario.kind](scenario, context, stub);

  return {
    id: `${index} ${scenario.kind}`,
    canvas: scenario.canvas,
    steps,
    expected: {
      paths: finalPaths(stub),
      alerts: stub.recorded.events
        .filter((event) => event.type === 'alert')
        .map((event) => String(event.data)),
    },
  };
}

module.exports = { buildScenario };
