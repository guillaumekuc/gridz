// Adapter between Gridz and the Photoshop DOM: the core works with points
// ({x, y}) and segments ([[x, y], [x, y]]); Photoshop wants PathPointInfo,
// SubPathInfo, Action Manager descriptors and CSXS events.
/* exported Gridz */
var Gridz = Gridz || {};

Gridz.photoshop = (function () {
  var GRID_NAME = 'Gridz';
  var PATH_NAMES = {
    grid: GRID_NAME,
    grab: 'grab [' + GRID_NAME + ']',
    lVP: 'lVP [' + GRID_NAME + ']',
    tVP: 'tVP [' + GRID_NAME + ']',
    rVP: 'rVP [' + GRID_NAME + ']',
    // Left over from older versions (VP cycles): deleted, never drawn.
    bVP: 'bVP [' + GRID_NAME + ']',
    // Perspective Match guides, by vanishing point count: the count is in
    // the name, so it survives a panel reload.
    guides1: 'guides 1VP [' + GRID_NAME + ']',
    guides2: 'guides 2VP [' + GRID_NAME + ']',
    guides3: 'guides 3VP [' + GRID_NAME + ']'
  };
  var HANDLE_ORDER = ['centerOfVision', 'left', 'top', 'right'];
  var PRINT_LAYER_OPACITY = 30;
  var PRINT_STROKE_WIDTH = 0.5;
  // Safety limit for the printed-layer numbering loop.
  var MAX_PRINTED_LAYERS = 10000;
  // A handle at infinity is a direction: its bezier handle (rightDirection)
  // is this many pixels from the anchor.
  var DIRECTION_LENGTH = 100;
  // A direction component under this (unit length) is read as none: Photoshop
  // stores path points in fixed point.
  var DIRECTION_EPSILON = 1e-3;

  if (ExternalObject.PlugPlugExternalObject == undefined) {
    ExternalObject.PlugPlugExternalObject = new ExternalObject('lib:PlugPlugExternalObject');
  }

  function documentPaths() {
    return app.activeDocument.pathItems;
  }

  // coordinates: [x, y], or [x, y, handleX, handleY] for a point whose
  // bezier handle (rightDirection) carries a direction.
  function cornerPoint(coordinates) {
    var point = new PathPointInfo();
    point.kind = PointKind.CORNERPOINT;
    point.anchor = [coordinates[0], coordinates[1]];
    point.leftDirection = point.anchor;
    point.rightDirection = coordinates.length > 2 ? [coordinates[2], coordinates[3]] : point.anchor;

    return point;
  }

  function openSubPath(pointList) {
    var subPath = new SubPathInfo();
    var points = [];
    var pointIndex;
    for (pointIndex = 0; pointIndex < pointList.length; pointIndex++) {
      points.push(cornerPoint(pointList[pointIndex]));
    }
    subPath.closed = false;
    subPath.operation = ShapeOperation.SHAPEADD;
    subPath.entireSubPath = points;

    return subPath;
  }

  // pointLists: one list of [x, y] per sub path.
  function drawPath(name, pointLists) {
    var subPaths = [];
    var listIndex;
    for (listIndex = 0; listIndex < pointLists.length; listIndex++) {
      subPaths.push(openSubPath(pointLists[listIndex]));
    }

    return documentPaths().add(name, subPaths);
  }

  function signOf(value) {
    return value > 0 ? 1 : -1;
  }

  // Without a direction given: the signs of its infinite coordinates.
  function infiniteDirection(handle) {
    var direction = {
      x: isFinite(handle.x) ? 0 : signOf(handle.x),
      y: isFinite(handle.y) ? 0 : signOf(handle.y)
    };
    var length = Math.sqrt(direction.x * direction.x + direction.y * direction.y);

    return length === 0 ? direction : { x: direction.x / length, y: direction.y / length };
  }

  // The grid and grab paths start with the four handles, one point each.
  // A handle at infinity (±Infinity in the core) is a direction, not a point:
  // a point at the center of vision whose bezier handle points along it. No
  // coordinate in the path is infinite: Photoshop stroking one (Enter with a
  // painting tool) loops forever, and moving one (crop, rotate) makes it NaN.
  // handle.direction: the true direction; else the infinite coordinates' signs.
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

  // A handle written as a direction comes back as the ±Infinity point the
  // core uses (a component along none of it stays at the anchor), with its
  // direction. A path from older versions holds ±Infinity (or NaN) anchors:
  // read as they are.
  function readHandle(pathPoint) {
    var anchor = pathPoint.anchor;
    var handle = pathPoint.rightDirection;
    var offset = { x: handle[0] - anchor[0], y: handle[1] - anchor[1] };
    var length = Math.sqrt(offset.x * offset.x + offset.y * offset.y);
    var direction;
    if (!(length > DIRECTION_EPSILON)) {
      return { x: anchor[0], y: anchor[1] };
    }

    direction = { x: offset.x / length, y: offset.y / length };

    return {
      x: Math.abs(direction.x) > DIRECTION_EPSILON ? signOf(direction.x) * Infinity : anchor[0],
      y: Math.abs(direction.y) > DIRECTION_EPSILON ? signOf(direction.y) * Infinity : anchor[1],
      direction: direction
    };
  }

  function readHandles(name) {
    var subPaths = documentPaths().getByName(name).subPathItems;
    var handles = {};
    var handleIndex;
    for (handleIndex = 0; handleIndex < HANDLE_ORDER.length; handleIndex++) {
      handles[HANDLE_ORDER[handleIndex]] = readHandle(subPaths[handleIndex].pathPoints[0]);
    }

    return handles;
  }

  function anchorAt(subPath, pointIndex) {
    var anchor = subPath.pathPoints[pointIndex].anchor;

    return { x: anchor[0], y: anchor[1] };
  }

  // A Perspective Match path: one point, or two lines of two points each.
  function readMatchPath(name) {
    var subPaths;
    try {
      subPaths = documentPaths().getByName(name).subPathItems;
    } catch (missing) {
      return null;
    }
    if (subPaths.length === 1 && subPaths[0].pathPoints.length === 1) {
      return { point: anchorAt(subPaths[0], 0) };
    }
    if (subPaths.length !== 2 || subPaths[0].pathPoints.length !== 2 ||
      subPaths[1].pathPoints.length !== 2) {
      return null;
    }

    return {
      lines: [
        [anchorAt(subPaths[0], 0), anchorAt(subPaths[0], 1)],
        [anchorAt(subPaths[1], 0), anchorAt(subPaths[1], 1)]
      ]
    };
  }

  // The first count sub paths, each as its list of anchors ({x, y}), or
  // null when the path is missing or shorter.
  function readSubPaths(name, count) {
    var subPaths;
    var lists = [];
    var subPathIndex;
    var pointIndex;
    var points;
    try {
      subPaths = documentPaths().getByName(name).subPathItems;
    } catch (missing) {
      return null;
    }
    if (subPaths.length < count) {
      return null;
    }
    for (subPathIndex = 0; subPathIndex < count; subPathIndex++) {
      points = [];
      for (pointIndex = 0; pointIndex < subPaths[subPathIndex].pathPoints.length; pointIndex++) {
        points.push(anchorAt(subPaths[subPathIndex], pointIndex));
      }
      lists.push(points);
    }

    return lists;
  }

  function hasPath(name) {
    try {
      documentPaths().getByName(name);
    } catch (missing) {
      return false;
    }

    return true;
  }

  function removePath(name) {
    documentPaths().getByName(name).remove();
  }

  function removePathIfAny(name) {
    if (hasPath(name)) {
      removePath(name);
    }
  }

  function selectPath(name) {
    documentPaths().getByName(name).select();
  }

  function deselectPath(name) {
    documentPaths().getByName(name).deselect();
  }

  function selectOrCreatePath(name) {
    if (!hasPath(name)) {
      documentPaths().add(name, []);
      return;
    }

    selectPath(name);
  }

  // The panel listens for these (Observer, through CEP's event bus).
  function dispatch(type, data) {
    var event = new CSXSEvent();
    event.type = type;
    event.data = data;
    event.dispatch();
  }

  // In pixels whatever the ruler units (width and height follow them).
  function canvasSize() {
    var size = { width: 0, height: 0 };
    if (app.documents.length == 0) {
      return size;
    }

    withPixelUnits(function () {
      size.width = parseInt(app.activeDocument.width);
      size.height = parseInt(app.activeDocument.height);
    });

    return size;
  }

  function setResolution(dotsPerInch) {
    if (app.documents.length == 0 || app.activeDocument.resolution === dotsPerInch) {
      return;
    }

    app.activeDocument.resizeImage(null, null, dotsPerInch, ResampleMethod.NONE);
  }

  // Path coordinates are in ruler units: switch to pixels for the work, then
  // back to the user's units.
  function withPixelUnits(work) {
    var rulerUnits = app.preferences.rulerUnits;
    var typeUnits = app.preferences.typeUnits;
    app.preferences.rulerUnits = Units.PIXELS;
    app.preferences.typeUnits = TypeUnits.PIXELS;
    try {
      work();
    } finally {
      app.preferences.rulerUnits = rulerUnits;
      app.preferences.typeUnits = typeUnits;
    }
  }

  // Tool list: https://stackoverflow.com/questions/29109677
  function currentTool() {
    var reference = new ActionReference();
    reference.putEnumerated(
      charIDToTypeID('capp'), charIDToTypeID('Ordn'), charIDToTypeID('Trgt')
    );

    return typeIDToStringID(
      executeActionGet(reference).getEnumerationType(stringIDToTypeID('tool'))
    );
  }

  function selectTool(tool) {
    var descriptor;
    var reference;
    if (!tool) {
      return;
    }

    descriptor = new ActionDescriptor();
    reference = new ActionReference();
    reference.putClass(app.stringIDToTypeID(tool));
    descriptor.putReference(app.charIDToTypeID('null'), reference);
    executeAction(app.charIDToTypeID('slct'), descriptor, DialogModes.NO);
  }

  function blackColor() {
    var color = new ActionDescriptor();
    var rgb = new ActionDescriptor();
    rgb.putDouble(charIDToTypeID('Rd  '), 0);
    rgb.putDouble(charIDToTypeID('Grn '), 0);
    rgb.putDouble(charIDToTypeID('Bl  '), 0);
    color.putObject(charIDToTypeID('Clr '), charIDToTypeID('RGBC'), rgb);

    return color;
  }

  function makeFilledLayer(color) {
    var layerReference = new ActionReference();
    var make = new ActionDescriptor();
    var fill = new ActionDescriptor();
    layerReference.putClass(stringIDToTypeID('contentLayer'));
    fill.putObject(charIDToTypeID('Type'), stringIDToTypeID('solidColorLayer'), color);
    make.putReference(charIDToTypeID('null'), layerReference);
    make.putObject(charIDToTypeID('Usng'), stringIDToTypeID('contentLayer'), fill);
    executeAction(charIDToTypeID('Mk  '), make, DialogModes.NO);
  }

  function strokeStyle(color, strokeWidth) {
    var stroke = new ActionDescriptor();
    stroke.putEnumerated(
      stringIDToTypeID('strokeStyleLineAlignment'),
      stringIDToTypeID('strokeStyleLineAlignment'),
      stringIDToTypeID('strokeStyleAlignCenter')
    );
    stroke.putObject(stringIDToTypeID('strokeStyleContent'), stringIDToTypeID('solidColorLayer'), color);
    stroke.putInteger(stringIDToTypeID('strokeStyleVersion'), 2);
    stroke.putBoolean(stringIDToTypeID('fillEnabled'), false);
    stroke.putBoolean(stringIDToTypeID('strokeEnabled'), true);
    stroke.putUnitDouble(stringIDToTypeID('strokeStyleLineWidth'), charIDToTypeID('#Pxl'), strokeWidth);

    return stroke;
  }

  function strokeOnly(color, strokeWidth) {
    var layerReference = new ActionReference();
    var change = new ActionDescriptor();
    var shapeStyle = new ActionDescriptor();
    layerReference.putEnumerated(
      stringIDToTypeID('contentLayer'), charIDToTypeID('Ordn'), charIDToTypeID('Trgt')
    );
    shapeStyle.putObject(stringIDToTypeID('strokeStyle'), stringIDToTypeID('strokeStyle'),
      strokeStyle(color, strokeWidth));
    change.putReference(charIDToTypeID('null'), layerReference);
    change.putObject(charIDToTypeID('T   '), stringIDToTypeID('shapeStyle'), shapeStyle);
    executeAction(charIDToTypeID('setd'), change, DialogModes.NO);
  }

  // The selected path becomes a shape layer: black stroke, no fill.
  function selectedPathToShape(strokeWidth) {
    var color = blackColor();
    makeFilledLayer(color);
    strokeOnly(color, strokeWidth);
  }

  // The first layer, at any depth inside groups, that passes the test.
  function findLayer(layers, test) {
    var layerIndex;
    var found;
    for (layerIndex = 0; layerIndex < layers.length; layerIndex++) {
      found = findInLayer(layers[layerIndex], test);
      if (found !== undefined) {
        return found;
      }
    }

    return undefined;
  }

  function findInLayer(layer, test) {
    if (test(layer)) {
      return layer;
    }

    return layer.typename === 'LayerSet' ? findLayer(layer.layers, test) : undefined;
  }

  // One walk over every layer (DOM reads are slow: walking once per try
  // froze Photoshop on files with many layers and printed grids): the numbers
  // "Gridz N ..." layers use, and the first group named groupName.
  function scanLayers(groupName) {
    var scan = { usedNumbers: {}, group: undefined };
    var numberPattern = /Gridz (\d+) /g;
    findLayer(app.activeDocument.layers, function (layer) {
      var name = layer.name;
      var match;
      numberPattern.lastIndex = 0;
      while ((match = numberPattern.exec(name)) !== null) {
        scan.usedNumbers[match[1]] = true;
      }
      if (scan.group === undefined && layer.typename === 'LayerSet' && name === groupName) {
        scan.group = layer;
      }

      return false;
    });

    return scan;
  }

  // "Gridz N": the first number no printed layer uses yet.
  function freeLayerNumber(usedNumbers) {
    var number;
    for (number = 0; number < MAX_PRINTED_LAYERS; number++) {
      if (!usedNumbers.hasOwnProperty(String(number))) {
        return number;
      }
    }

    return undefined;
  }

  // The grid as a faint shape layer, named after its rotations, inside the
  // group of its camera (groupName).
  function printGrid(rotationLabel, groupName) {
    var number;
    var layer;
    var scan;
    var group;
    selectPath(PATH_NAMES.grid);
    selectedPathToShape(PRINT_STROKE_WIDTH);
    layer = app.activeDocument.activeLayer;
    layer.opacity = PRINT_LAYER_OPACITY;
    scan = scanLayers(groupName);
    number = freeLayerNumber(scan.usedNumbers);
    if (number !== undefined) {
      layer.name = GRID_NAME + ' ' + number + ' ' + rotationLabel;
    }
    group = scan.group;
    if (group === undefined) {
      group = app.activeDocument.layerSets.add();
      group.name = groupName;
    }
    layer.move(group, ElementPlacement.INSIDE);
    app.activeDocument.activeLayer = layer;
    deselectPath(PATH_NAMES.grid);
  }

  function collectGroups(layers, found) {
    var layerIndex;
    for (layerIndex = 0; layerIndex < layers.length; layerIndex++) {
      if (layers[layerIndex].typename === 'LayerSet') {
        found.push(layers[layerIndex]);
        collectGroups(layers[layerIndex].layers, found);
      }
    }

    return found;
  }

  // rename(name): the group's new name, or undefined to leave it.
  function renameGroups(rename) {
    var groups = collectGroups(app.activeDocument.layers, []);
    var groupIndex;
    var newName;
    for (groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      newName = rename(groups[groupIndex].name);
      if (newName !== undefined && newName !== groups[groupIndex].name) {
        groups[groupIndex].name = newName;
      }
    }
  }

  var pendingWork = null;

  function runPendingWork() {
    var work = pendingWork;
    pendingWork = null;
    work();
  }

  // The history state Gridz added last: its name, document and the state
  // count right after it, to tell whether it is still the newest one.
  var lastStep = null;

  // stepName is the newest history state, the one Gridz added, and the
  // document shows it (not undone): nothing happened since.
  function isOwnNewestStep(document, stepName) {
    var states = document.historyStates;
    if (lastStep === null || !states || lastStep.name !== stepName ||
      lastStep.documentId !== document.id || states.length !== lastStep.count || states.length < 2) {
      return false;
    }

    return states[states.length - 1].name === stepName &&
      document.activeHistoryState.name === stepName;
  }

  // Previews and commits: a preview's step replaces the previous preview
  // while it is still the newest state, and the commit replaces the last
  // preview, so a scrub or a live match leaves one step, not one per redraw.
  // Anything else on top (a user's step, an undo) is never reverted.
  function revertOwnStep(document, replacedName) {
    var states = document.historyStates;
    if (replacedName && isOwnNewestStep(document, replacedName)) {
      document.activeHistoryState = states[states.length - 2];
    }
  }

  function rememberStep(document, stepName) {
    lastStep = document.historyStates ?
      { name: stepName, documentId: document.id, count: document.historyStates.length } : null;
  }

  // The newest history state now, to fold everything after it into one step
  // later (inHistoryStep's mark). null without a history.
  function historyMark() {
    var document = app.activeDocument;
    var states = document.historyStates;
    if (!states || states.length === 0) {
      return null;
    }

    return { documentId: document.id, count: states.length, name: states[states.length - 1].name };
  }

  // The mark is still in this document's history, nothing is undone, and
  // something came after it.
  function canFoldSince(document, mark) {
    var states = document.historyStates;
    if (!mark || !states || mark.documentId !== document.id || states.length <= mark.count) {
      return false;
    }

    return states[mark.count - 1].name === mark.name &&
      document.activeHistoryState === states[states.length - 1];
  }

  // work as one history state named stepName (one Undo reverts it all).
  // replacedName: a Gridz step this one replaces when it is the newest (see
  // revertOwnStep). mark (historyMark): every state after it is replaced
  // instead, when the caller knows they are all its own or path edits.
  function inHistoryStep(stepName, work, replacedName, mark) {
    var document = app.activeDocument;
    if (typeof document.suspendHistory !== 'function') {
      work();
      return;
    }

    if (canFoldSince(document, mark)) {
      document.activeHistoryState = document.historyStates[mark.count - 1];
    } else {
      revertOwnStep(document, replacedName);
    }
    pendingWork = work;
    document.suspendHistory(stepName, 'Gridz.photoshop.runPendingWork()');
    rememberStep(document, stepName);
  }

  // Event ids the panel registers to hear frame changes, as "kind:id,...".
  function eventIds(stringIds) {
    var pairs = [];
    var kind;
    for (kind in stringIds) {
      if (stringIds.hasOwnProperty(kind)) {
        pairs.push(kind + ':' + stringIDToTypeID(stringIds[kind]));
      }
    }

    return pairs.join(',');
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
    readMatchPath: readMatchPath,
    readSubPaths: readSubPaths,
    hasPath: hasPath,
    removePath: removePath,
    removePathIfAny: removePathIfAny,
    selectPath: selectPath,
    deselectPath: deselectPath,
    selectOrCreatePath: selectOrCreatePath,
    dispatch: dispatch,
    canvasSize: canvasSize,
    setResolution: setResolution,
    withPixelUnits: withPixelUnits,
    currentTool: currentTool,
    selectTool: selectTool,
    printGrid: printGrid
  };
}());
