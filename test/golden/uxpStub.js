// Fake of the Photoshop UXP module (require('photoshop')): just enough for
// the UXP host (com.guillaumekuc.gridz-uxp/host) to run in Node, recording
// the paths it draws, the events it sends and its alerts like the
// ExtendScript stub (photoshopStub.js), so both hosts meet one expected.json.
const { pointCoordinates } = require('./photoshopStub.js');

const constants = {
  PointKind: { CORNERPOINT: 'cornerPoint' },
  ShapeOperation: { SHAPEADD: 'shapeAdd' },
  ResampleMethod: { NONE: 'none' },
  RulerUnits: { PIXELS: 'pixels' },
  LayerKind: { GROUP: 'group', NORMAL: 'pixel' },
  ElementPlacement: { PLACEINSIDE: 'placeInside', PLACEBEFORE: 'placeBefore' },
  DocumentMode: { RGB: 'RGBColorMode' },
};

function toAnchors(subPath) {
  return subPath.entireSubPath.map(pointCoordinates);
}

function toPathItem(name, subPaths, items) {
  const pathItem = {
    name,
    subPathItems: subPaths.map((subPath) => ({
      pathPoints: subPath.entireSubPath.map((point) => ({
        anchor: point.anchor,
        leftDirection: point.leftDirection || point.anchor,
        rightDirection: point.rightDirection || point.anchor,
      })),
    })),
    remove() {
      items.splice(items.indexOf(pathItem), 1);
    },
    select() {},
    deselect() {},
  };

  return pathItem;
}

// An array (the adapter walks it) with UXP's add and the ExtendScript-like
// getByName the shared test helpers use.
function createPathItems(recorded) {
  const items = [];
  items.add = (name, subPaths) => {
    const pathItem = toPathItem(name, subPaths, items);
    items.push(pathItem);
    recorded.paths.push({ name, subPaths: subPaths.map(toAnchors) });

    return pathItem;
  };
  items.getByName = (name) => {
    const found = items.find((pathItem) => pathItem.name === name);
    if (!found) {
      throw new Error(`no path ${name}`);
    }

    return found;
  };

  return items;
}

// Photoshop's history, just enough for the adapter: a suspension adds one
// state at resume (dropping the undone ones after the shown state), and a
// selected older state undoes to it.
function createHistory() {
  const states = [{ id: 1, name: 'Open' }];
  let shown = 0;
  let nextId = 2;

  function push(name) {
    states.splice(shown + 1);
    states.push({ id: nextId++, name });
    shown = states.length - 1;
  }

  return {
    states,
    shownState: () => states[shown],
    show(stateId) {
      shown = states.findIndex((state) => state.id === stateId);
    },
    push,
    hostControl: {
      suspendHistory: async ({ name }) => ({ name }),
      resumeHistory: async (suspension) => push(suspension.name),
    },
    names: () => states.map((state) => state.name),
  };
}

// batchPlay: the current tool follows the last "select" of a tool (the
// brush at first); a selected history state is shown; printing is ignored.
function createAction(session) {
  function play(descriptor) {
    const target = descriptor._target && descriptor._target[0];
    if (descriptor._obj === 'get' && target && target._property === 'tool') {
      return { tool: { _enum: session.tool } };
    }
    if (descriptor._obj === 'select' && target && target._ref === 'historyState') {
      session.history.show(target._id);
    } else if (descriptor._obj === 'select' && target) {
      session.tool = target._ref;
    }

    return {};
  }

  return { batchPlay: (descriptors) => descriptors.map(play) };
}

function createDocument(canvasSize, recorded, session) {
  const document = {
    id: 1,
    width: canvasSize.width,
    height: canvasSize.height,
    resolution: 72,
    async resizeImage() {},
    pathItems: createPathItems(recorded),
    layers: [],
    activeLayers: [{ name: '', opacity: 100, move() {} }],
    async createLayerGroup({ name }) {
      const group = { name, kind: constants.LayerKind.GROUP, layers: [] };
      document.layers.push(group);

      return group;
    },
  };
  Object.defineProperty(document, 'historyStates', {
    get: () => (session.history ? session.history.states : undefined),
  });
  Object.defineProperty(document, 'activeHistoryState', {
    get: () => (session.history ? session.history.shownState() : undefined),
  });

  return document;
}

function createUxpStub(canvasSize) {
  const recorded = { paths: [], events: [] };
  const session = { tool: 'paintbrushTool', history: null };
  const activeDocument = createDocument(canvasSize, recorded, session);
  const app = {
    activeDocument,
    documents: { length: 1 },
    PathPointInfo: function PathPointInfo() {},
    SubPathInfo: function SubPathInfo() {},
    async showAlert(message) {
      recorded.events.push({ type: 'alert', data: message });
    },
  };
  const core = {
    executeAsModal: async (work) =>
      work(session.history ? { hostControl: session.history.hostControl } : {}),
  };
  // History on: returns the state names, oldest first.
  function addHistory() {
    session.history = createHistory();

    return session.history.names;
  }
  function addUserStep(name) {
    session.history.push(name);
  }

  return {
    recorded,
    app,
    addHistory,
    addUserStep,
    photoshopModule: { app, core, action: createAction(session), constants },
  };
}

module.exports = { createUxpStub, constants };
