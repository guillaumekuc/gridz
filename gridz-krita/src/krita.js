// Adapter between Gridz and Krita, in the place of Host/photoshop.jsx: the
// CEP facade (Host/gridz.jsx) runs unchanged in Krita's QJSEngine and calls
// `Gridz.photoshop`, so this sets that slot to the same 22 functions. Krita's
// side is `kritaNative`, a Python object (gridz/native.py) taking and giving
// JSON: the grid is a paint layer and its values, the guides vector layers, in
// pixels. Krita has no history suspension for scripts, and scripted shape
// edits stay out of its undo stack: a history step is just the work.
/* exported Gridz */
var Gridz = Gridz || {};

Gridz.krita = (function () {
  var GRID_NAME = 'Gridz';
  // The facade's path names: the same as in Photoshop.
  var PATH_NAMES = {
    grid: GRID_NAME,
    grab: 'grab [' + GRID_NAME + ']',
    lVP: 'lVP [' + GRID_NAME + ']',
    tVP: 'tVP [' + GRID_NAME + ']',
    rVP: 'rVP [' + GRID_NAME + ']',
    bVP: 'bVP [' + GRID_NAME + ']',
    guides1: 'guides 1VP [' + GRID_NAME + ']',
    guides2: 'guides 2VP [' + GRID_NAME + ']',
    guides3: 'guides 3VP [' + GRID_NAME + ']',
    preview: 'preview [' + GRID_NAME + ']'
  };
  var HANDLE_ORDER = ['centerOfVision', 'left', 'top', 'right'];
  // A handle at infinity is a direction: its bezier handle is this many
  // pixels from the anchor (as in Photoshop).
  var DIRECTION_LENGTH = 100;
  var DIRECTION_EPSILON = 1e-3;
  // The facade's tool names (Photoshop's) for Krita's tool ids, both ways.
  // Moving path nodes is Krita's Edit Shapes tool (PathTool) for both the
  // pen (Grab) and Direct Selection (the guides).
  var TOOL_IDS = {
    directSelectTool: 'PathTool',
    penTool: 'PathTool',
    pathComponentSelectTool: 'InteractionTool',
    freeformPenTool: 'KritaShape/KisToolPath',
    handTool: 'PanTool',
    zoomTool: 'ZoomTool',
    paintbrushTool: 'KritaShape/KisToolBrush'
  };
  var TOOL_NAMES = {
    PathTool: 'directSelectTool',
    InteractionTool: 'pathComponentSelectTool',
    'KritaShape/KisToolPath': 'freeformPenTool',
    PanTool: 'handTool',
    ZoomTool: 'zoomTool',
    'KritaShape/KisToolBrush': 'paintbrushTool'
  };

  function nativeHost() {
    return kritaNative;
  }

  function parsed(text) {
    return text ? JSON.parse(text) : null;
  }

  // pointLists: one list per sub path, each point [x, y] or [x, y, handleX,
  // handleY] (a bezier handle carrying a direction).
  function drawPath(name, pointLists) {
    nativeHost().writePath(name, JSON.stringify(pointLists));
  }

  // The sub paths of a path as lists of [x, y, handleX, handleY], or null.
  function readPoints(name) {
    return parsed(nativeHost().readPath(name));
  }

  function signOf(value) {
    return value > 0 ? 1 : -1;
  }

  function infiniteDirection(handle) {
    var direction = {
      x: isFinite(handle.x) ? 0 : signOf(handle.x),
      y: isFinite(handle.y) ? 0 : signOf(handle.y)
    };
    var length = Math.sqrt(direction.x * direction.x + direction.y * direction.y);

    return length === 0 ? direction : { x: direction.x / length, y: direction.y / length };
  }

  // The four handles, one point each; one at infinity is a point at the
  // center of vision whose handle points along it (no infinite coordinate).
  function handleLists(handles) {
    var lists = [];
    var center = handles.centerOfVision;
    var handleIndex;
    var point;
    var direction;
    for (handleIndex = 0; handleIndex < HANDLE_ORDER.length; handleIndex++) {
      point = handles[HANDLE_ORDER[handleIndex]];
      if (isFinite(point.x) && isFinite(point.y)) {
        lists.push([[point.x, point.y]]);
      } else {
        direction = point.direction || infiniteDirection(point);
        lists.push([[center.x, center.y,
          center.x + direction.x * DIRECTION_LENGTH, center.y + direction.y * DIRECTION_LENGTH]]);
      }
    }

    return lists;
  }

  // point: [x, y, handleX, handleY]. A handle off the anchor is a direction:
  // back to the ±Infinity point the core uses.
  function readHandle(point) {
    var offset = { x: point[2] - point[0], y: point[3] - point[1] };
    var length = Math.sqrt(offset.x * offset.x + offset.y * offset.y);
    var direction;
    if (!(length > DIRECTION_EPSILON)) {
      return { x: point[0], y: point[1] };
    }

    direction = { x: offset.x / length, y: offset.y / length };

    return {
      x: Math.abs(direction.x) > DIRECTION_EPSILON ? signOf(direction.x) * Infinity : point[0],
      y: Math.abs(direction.y) > DIRECTION_EPSILON ? signOf(direction.y) * Infinity : point[1],
      direction: direction
    };
  }

  // Missing handles (a path shorter than four sub paths) read as NaN, which
  // the facade treats as unreadable.
  function readHandles(name) {
    var lists = readPoints(name) || [];
    var handles = {};
    var handleIndex;
    for (handleIndex = 0; handleIndex < HANDLE_ORDER.length; handleIndex++) {
      handles[HANDLE_ORDER[handleIndex]] = lists[handleIndex] && lists[handleIndex].length ?
        readHandle(lists[handleIndex][0]) : { x: NaN, y: NaN };
    }

    return handles;
  }

  // The first count sub paths (all without count) as lists of anchors
  // ({x, y}), or null when the path is missing or shorter.
  function readSubPaths(name, count) {
    var lists = readPoints(name);
    var anchors = [];
    var listIndex;
    var pointIndex;
    var points;
    if (lists === null) {
      return null;
    }
    if (count === undefined) {
      count = lists.length;
    }
    if (lists.length < count) {
      return null;
    }
    for (listIndex = 0; listIndex < count; listIndex++) {
      points = [];
      for (pointIndex = 0; pointIndex < lists[listIndex].length; pointIndex++) {
        points.push({ x: lists[listIndex][pointIndex][0], y: lists[listIndex][pointIndex][1] });
      }
      anchors.push(points);
    }

    return anchors;
  }

  function hasPath(name) {
    return nativeHost().hasPath(name) === true;
  }

  function removePath(name) {
    nativeHost().removePath(name);
  }

  function removePathIfAny(name) {
    if (hasPath(name)) {
      removePath(name);
    }
  }

  // Shown (and selected, for the Edit Shapes tool); the other Gridz paths
  // hidden: Photoshop shows one path at a time, and the facade counts on it.
  function selectPath(name) {
    nativeHost().showPath(name, true);
  }

  function deselectPath(name) {
    nativeHost().showPath(name, false);
  }

  // The panel listens for these (varArray, canvasArray, gridExists, docId,
  // grabExit), handed over after the call.
  function dispatch(type, data) {
    nativeHost().dispatch(type, JSON.stringify(data === undefined ? null : data));
  }

  function canvasSize() {
    return parsed(nativeHost().canvasSize()) || { width: 0, height: 0 };
  }

  // Path coordinates are pixels whatever the document's resolution (the
  // native side scales to Krita's points): nothing to resize or switch.
  function setResolution() {}

  function withPixelUnits(work) {
    work();
  }

  function currentTool() {
    var toolId = nativeHost().currentTool();

    return TOOL_NAMES[toolId] || toolId;
  }

  function selectTool(tool) {
    if (!tool) {
      return;
    }

    nativeHost().selectTool(TOOL_IDS[tool] || tool);
  }

  // The grid as a faint copy on a layer of its own, named after its
  // rotations, inside its camera's group (native side).
  function printGrid(rotationLabel, groupName) {
    nativeHost().printGrid(PATH_NAMES.grid, rotationLabel, groupName);
  }

  // rename(name): the group layer's new name, or undefined to leave it.
  function renameGroups(rename) {
    var names = parsed(nativeHost().groupNames()) || [];
    var nameIndex;
    var newName;
    for (nameIndex = 0; nameIndex < names.length; nameIndex++) {
      newName = rename(names[nameIndex]);
      if (newName !== undefined && newName !== names[nameIndex]) {
        nativeHost().renameGroup(nameIndex, newName);
      }
    }
  }

  // No history to fold into: the work runs as it is.
  function inHistoryStep(stepName, work) {
    work();
  }

  function historyMark() {
    return null;
  }

  function runPendingWork() {}

  // The docker polls the frame itself: no Photoshop event ids.
  function eventIds() {
    return '';
  }

  return {
    PATH_NAMES: PATH_NAMES,
    renameGroups: renameGroups,
    runPendingWork: runPendingWork,
    inHistoryStep: inHistoryStep,
    historyMark: historyMark,
    eventIds: eventIds,
    drawPath: drawPath,
    handleLists: handleLists,
    readHandles: readHandles,
    readHandle: readHandle,
    readPoints: readPoints,
    readSubPaths: readSubPaths,
    hasPath: hasPath,
    removePath: removePath,
    removePathIfAny: removePathIfAny,
    selectPath: selectPath,
    deselectPath: deselectPath,
    dispatch: dispatch,
    canvasSize: canvasSize,
    setResolution: setResolution,
    withPixelUnits: withPixelUnits,
    currentTool: currentTool,
    selectTool: selectTool,
    printGrid: printGrid
  };
}());

// The facade's adapter slot.
Gridz.photoshop = Gridz.krita;
