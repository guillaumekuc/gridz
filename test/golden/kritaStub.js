// Fake of Krita's side of the Krita host (gridz-krita/gridz/native.py): the
// `kritaNative` object the adapter calls, with JSON in and out. Its paths
// are kept as Photoshop-like path items, so the shared helpers (userPaths.js,
// checks.js) move their points as they do in the other stubs; it records the
// paths drawn and the events sent like them, so all hosts meet one expected.json.
const { pointCoordinates } = require('./photoshopStub.js');

// A point [x, y] or [x, y, handleX, handleY] as a path point.
function toPathPoint(coordinates) {
  const anchor = [coordinates[0], coordinates[1]];

  return { anchor, rightDirection: coordinates.length > 2 ? [coordinates[2], coordinates[3]] : anchor };
}

function toPathItem(name, pointLists, byName) {
  return {
    name,
    subPathItems: pointLists.map((points) => ({ pathPoints: points.map(toPathPoint) })),
    remove() {
      byName.delete(name);
    },
  };
}

function recordPath(recorded, name, pointLists) {
  recorded.paths.push({ name, subPaths: pointLists.map((points) =>
    points.map((coordinates) => pointCoordinates(toPathPoint(coordinates)))) });
}

// pathItems.add(name, subPaths) as the helpers call it (Photoshop's
// SubPathInfo shape: entireSubPath of { anchor, rightDirection }), recorded
// like the other stubs record it.
function createPathItems(byName, recorded) {
  return {
    add(name, subPaths) {
      const pointLists = subPaths.map((subPath) => subPath.entireSubPath.map((point) =>
        [...point.anchor, ...(point.rightDirection || point.anchor)]));
      byName.set(name, toPathItem(name, pointLists, byName));
      recordPath(recorded, name, pointLists);
    },
    getByName(name) {
      if (!byName.has(name)) {
        throw new Error(`no path ${name}`);
      }

      return byName.get(name);
    },
  };
}

function groupsIn(layers, found) {
  for (const layer of layers) {
    if (layer.typename === 'LayerSet') {
      found.push(layer);
      groupsIn(layer.layers, found);
    }
  }

  return found;
}

function createNative(document, recorded, session) {
  const byName = session.paths;

  return {
    hasDocument: () => true,
    documentId: () => String(document.id),
    canvasSize: () => JSON.stringify({ width: document.width, height: document.height }),
    hasPath: (name) => byName.has(name),
    readPath(name) {
      if (!byName.has(name)) {
        return '';
      }

      return JSON.stringify(byName.get(name).subPathItems.map((subPath) =>
        subPath.pathPoints.map((point) => [...point.anchor, ...point.rightDirection])));
    },
    writePath(name, json) {
      const pointLists = JSON.parse(json);
      session.written.set(name, pointLists);
      byName.set(name, toPathItem(name, pointLists, byName));
      recordPath(recorded, name, pointLists);
    },
    removePath: (name) => byName.delete(name),
    showPath() {},
    dispatch: (type, json) => recorded.events.push({ type, data: JSON.parse(json) }),
    alert: (message) => recorded.events.push({ type: 'alert', data: message }),
    currentTool: () => session.tool,
    selectTool(toolId) {
      session.tool = toolId;
    },
    printGrid: (name, layerLabel, groupName) => session.prints.push({ layerLabel, groupName }),
    groupNames: () => JSON.stringify(groupsIn(document.layers, []).map((group) => group.name)),
    renameGroup(index, newName) {
      groupsIn(document.layers, [])[index].name = newName;
    },
  };
}

function createKritaStub(canvasSize) {
  const recorded = { paths: [], events: [] };
  // written: each path's point lists as the adapter sent them (Bézier
  // points keep their six values).
  const session = { prints: [], paths: new Map(), written: new Map(), tool: 'KritaShape/KisToolBrush' };
  const activeDocument = {
    id: 1,
    width: canvasSize.width,
    height: canvasSize.height,
    layers: [],
    pathItems: createPathItems(session.paths, recorded),
  };

  return {
    recorded,
    app: { activeDocument },
    kritaNative: createNative(activeDocument, recorded, session),
    prints: session.prints,
    written: (name) => session.written.get(name),
  };
}

module.exports = { createKritaStub };
