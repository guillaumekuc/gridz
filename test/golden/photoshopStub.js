// Fake of the Photoshop ExtendScript DOM: just enough for hostScript.jsx to
// run in Node, recording the paths it draws and the events it sends.
function createPhotoshopStub(canvasSize) {
  const recorded = { paths: [], events: [] };
  const pathItems = createPathItems(recorded);
  const activeDocument = {
    id: 1,
    width: canvasSize.width,
    height: canvasSize.height,
    resolution: 72,
    resizeImage() {},
    pathItems,
    layers: [],
    activeLayer: {},
  };
  const app = {
    activeDocument,
    documents: { length: 1 },
    preferences: { rulerUnits: 'cm', typeUnits: 'pt' },
  };

  return { recorded, globals: createGlobals(app, recorded) };
}

function createPathItems(recorded) {
  const byName = new Map();

  return {
    add(name, subPaths) {
      const pathItem = toPathItem(name, subPaths, byName);
      byName.set(name, pathItem);
      recorded.paths.push({ name, subPaths: subPaths.map(toAnchors) });

      return pathItem;
    },
    getByName(name) {
      if (!byName.has(name)) {
        throw new Error(`no path ${name}`);
      }

      return byName.get(name);
    },
  };
}

function toPathItem(name, subPaths, byName) {
  return {
    name,
    subPathItems: subPaths.map((subPath) => ({
      pathPoints: subPath.entireSubPath.map((point) => ({
        anchor: point.anchor,
        rightDirection: point.rightDirection || point.anchor,
      })),
    })),
    remove() {
      byName.delete(name);
    },
    select() {},
    deselect() {},
  };
}

// A point: [x, y], or [x, y, handleX, handleY] when its bezier handle
// (rightDirection) is off the anchor (a handle at infinity, as a direction).
function toAnchors(subPath) {
  return subPath.entireSubPath.map(pointCoordinates);
}

function pointCoordinates(point) {
  const anchor = point.anchor.map(roundNumber);
  const handle = (point.rightDirection || point.anchor).map(roundNumber);

  return handle[0] === anchor[0] && handle[1] === anchor[1] ? anchor : [...anchor, ...handle];
}

function roundNumber(value) {
  return Math.round(value * 1e6) / 1e6;
}

function createGlobals(app, recorded) {
  function CSXSEvent() {}
  CSXSEvent.prototype.dispatch = function dispatch() {
    recorded.events.push({ type: this.type, data: this.data });
  };
  function ExternalObject() {}
  function alertUser(message) {
    recorded.events.push({ type: 'alert', data: message });
  }

  return {
    app,
    alert: alertUser,
    ...createActionManagerStub(app),
    CSXSEvent,
    ExternalObject,
    PathPointInfo: function PathPointInfo() {},
    SubPathInfo: function SubPathInfo() {},
    PointKind: { CORNERPOINT: 'corner' },
    ShapeOperation: { SHAPEADD: 'add' },
    Units: { PIXELS: 'px' },
    TypeUnits: { PIXELS: 'px' },
    ResampleMethod: { NONE: 'none' },
    Math,
    isNaN,
    parseInt,
    Infinity,
    RegExp,
  };
}

// Action Manager calls: only tool switching does something here, the
// current tool follows the last "select" of a tool (the brush at first).
function createActionManagerStub(app) {
  let tool = 'paintbrushTool';
  let lastClass = null;
  function ActionStub() {}
  ActionStub.prototype.putClass = function putClass(name) {
    lastClass = name;
  };
  ActionStub.prototype.putReference = function putReference() {};
  ActionStub.prototype.putEnumerated = function putEnumerated() {};
  function toTypeId(name) {
    return name;
  }
  app.charIDToTypeID = toTypeId;
  app.stringIDToTypeID = toTypeId;

  return {
    ActionDescriptor: ActionStub,
    ActionReference: ActionStub,
    DialogModes: { NO: 'no' },
    charIDToTypeID: toTypeId,
    stringIDToTypeID: toTypeId,
    typeIDToStringID: toTypeId,
    executeAction(id) {
      if (id === 'slct' && lastClass) {
        tool = lastClass;
      }
    },
    executeActionGet() {
      return { getEnumerationType: () => tool };
    },
  };
}

module.exports = { createPhotoshopStub, pointCoordinates };
