// The hosts the golden checks run against, behind one shape (Adapter):
// { app, recorded, run(code), addHistory(), addUserStep(name), addGroup(name) }.
// run(code) takes the panel's call as CEP wrote it ('Gridz.update();') and
// resolves with its answer: evalScript for CEP, the bridge for UXP, the
// QJSEngine's evaluate for Krita. hasHistory false: a host with no history
// steps (Krita), whose history checks are skipped.
const virtualMachine = require('vm');
const photoshopStub = require('./photoshopStub.js');
const uxpStub = require('./uxpStub.js');
const kritaStub = require('./kritaStub.js');
const hostSource = require('./hostSource.js');
const { createBridge } = require('../../com.guillaumekuc.gridz-uxp/host/bridge.js');

const HOST_EVENTS = ['varArray', 'canvasArray', 'gridExists', 'docId', 'grabExit'];

// Photoshop's ExtendScript history, just enough for inHistoryStep:
// suspendHistory adds a state (dropping the undone ones after the shown
// state), and showing an older state undoes to it.
function addExtendScriptHistory(app, context) {
  const document = app.activeDocument;
  const states = [{ name: 'Open' }];
  let shown = 0;
  document.historyStates = states;
  Object.defineProperty(document, 'activeHistoryState', {
    get: () => states[shown],
    set: (state) => {
      shown = states.indexOf(state);
    },
  });
  document.suspendHistory = (name, script) => {
    states.splice(shown + 1);
    virtualMachine.runInContext(script, context);
    states.push({ name });
    shown = states.length - 1;
  };
  document.addUserStep = (name) => {
    states.splice(shown + 1);
    states.push({ name });
    shown = states.length - 1;
  };

  return () => states.map((state) => state.name);
}

function createCepHost(canvas) {
  const stub = photoshopStub.createPhotoshopStub(canvas);
  const context = virtualMachine.createContext(stub.globals);
  const app = stub.globals.app;
  virtualMachine.runInContext(hostSource.readHostSource(), context);

  return {
    name: 'CEP',
    app,
    recorded: stub.recorded,
    run: async (code) => virtualMachine.runInContext(code, context),
    addHistory: () => addExtendScriptHistory(app, context),
    addUserStep: (name) => app.activeDocument.addUserStep(name),
    addGroup(name) {
      const group = { typename: 'LayerSet', name, layers: [] };
      app.activeDocument.layers.push(group);

      return group;
    },
  };
}

// The panel's string calls run against a `Gridz` whose every function
// queues on the bridge: the last call's promise settles after the others.
function createUxpHost(canvas) {
  const stub = uxpStub.createUxpStub(canvas);
  const bridge = createBridge(stub.photoshopModule);
  const gridzCalls = new Proxy({}, {
    get: (target, name) => (...args) => bridge.call(name, ...args),
  });
  const context = virtualMachine.createContext({ Gridz: gridzCalls });
  HOST_EVENTS.forEach((type) => bridge.addEventListener(type, (event) =>
    stub.recorded.events.push({ type, data: event.data })));

  return {
    name: 'UXP',
    app: stub.app,
    recorded: stub.recorded,
    run: async (code) => virtualMachine.runInContext(code, context),
    addHistory: stub.addHistory,
    addUserStep: stub.addUserStep,
    addGroup(name) {
      const group = { kind: uxpStub.constants.LayerKind.GROUP, name, layers: [] };
      stub.app.activeDocument.layers.push(group);

      return group;
    },
  };
}

// The facade and core/ as Krita's QJSEngine runs them (gridz-krita/gridz/host.js,
// built), over a stub of the Python side.
function createKritaHost(canvas) {
  const stub = kritaStub.createKritaStub(canvas);
  const context = virtualMachine.createContext({ kritaNative: stub.kritaNative });
  virtualMachine.runInContext(hostSource.readKritaHostSource(), context);

  return {
    name: 'Krita',
    hasHistory: false,
    written: stub.written,
    prints: stub.prints,
    app: stub.app,
    recorded: stub.recorded,
    run: async (code) => virtualMachine.runInContext(code, context),
    addHistory: () => null,
    addUserStep() {},
    addGroup(name) {
      const group = { typename: 'LayerSet', name, layers: [] };
      stub.app.activeDocument.layers.push(group);

      return group;
    },
  };
}

module.exports = { createCepHost, createUxpHost, createKritaHost };
