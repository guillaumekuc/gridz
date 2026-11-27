// Turns each golden scenario into the steps Photoshop replays (host calls and
// the user's pen-tool paths) and the state it must end in. Both come from the
// Node stub running the same host script: the stub's output is the golden.
const virtualMachine = require('vm');
const photoshopStub = require('../golden/photoshopStub.js');
const hostCalls = require('../golden/hostCalls.js');
const userPaths = require('../golden/userPaths.js');

const GRAB_PATH = 'grab [Gridz]';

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
    subPath.pathPoints.map((point) => point.anchor.slice()),
  );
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

const builders = {
  grid: (scenario, context) =>
    runSteps([...drawSteps(scenario), call(hostCalls.fetchFromPath)], context),
  grab: (scenario, context, stub) => [
    ...runSteps([...drawSteps(scenario), call(hostCalls.grabInit)], context),
    ...grabUserSteps(scenario, stub),
    ...runSteps([call(hostCalls.receiveVars(scenario.vars)), call(hostCalls.grab)], context),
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
