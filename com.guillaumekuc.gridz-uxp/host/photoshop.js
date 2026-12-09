// Adapter between Gridz and the Photoshop UXP DOM: the core works with points
// ({x, y}) and segments; Photoshop wants PathPointInfo, SubPathInfo and
// batchPlay descriptors. The fork of Host/photoshop.jsx (CEP): same shape,
// async where UXP is (history suspension, layer groups, image resize).
// photoshopModule: require('photoshop'), or a stub in the tests.
// events: the emitter the panel listens to (events.js).

const { rasterize } = require('./gridImage.js');

const GRID_NAME = 'Gridz';
const PATH_NAMES = {
  grid: GRID_NAME,
  grab: `grab [${GRID_NAME}]`,
  // Left over from older versions (pen-drawn match slots): deleted, never drawn.
  lVP: `lVP [${GRID_NAME}]`,
  tVP: `tVP [${GRID_NAME}]`,
  rVP: `rVP [${GRID_NAME}]`,
  bVP: `bVP [${GRID_NAME}]`,
  // Perspective Match guides, by vanishing point count: the count is in
  // the name, so it survives a panel reload.
  guides1: `guides 1VP [${GRID_NAME}]`,
  guides2: `guides 2VP [${GRID_NAME}]`,
  guides3: `guides 3VP [${GRID_NAME}]`,
  // The grid solved from the guides, a path of its own beside them.
  preview: `preview [${GRID_NAME}]`,
};
const HANDLE_ORDER = ['centerOfVision', 'left', 'top', 'right'];
const PRINT_LAYER_OPACITY = 30;
const PRINT_STROKE_WIDTH = 0.5;
// Safety limit for the printed-layer numbering loop.
const MAX_PRINTED_LAYERS = 10000;
// A handle at infinity is a direction: its bezier handle (rightDirection)
// is this many pixels from the anchor.
const DIRECTION_LENGTH = 100;
// A direction component under this (unit length) is read as none: Photoshop
// stores path points in fixed point.
const DIRECTION_EPSILON = 1e-3;
const PRINTED_NUMBER = /Gridz (\d+) /g;
const SYNC = { synchronousExecution: true };
// The grid shown as pixels (Imaging API): a locked layer on top, the path
// kept underneath for Grab, Persp. Match and Print. The Persp. Match
// preview is pixels too, in a layer of its own (no path).
const IMAGE_NAMES = {
  grid: `${GRID_NAME} grid`,
  preview: `${PATH_NAMES.preview} grid`,
};

function signOf(value) {
  return value > 0 ? 1 : -1;
}

// Without a direction given: the signs of its infinite coordinates.
function infiniteDirection(handle) {
  const direction = {
    x: isFinite(handle.x) ? 0 : signOf(handle.x),
    y: isFinite(handle.y) ? 0 : signOf(handle.y),
  };
  const length = Math.hypot(direction.x, direction.y);

  return length === 0 ? direction : { x: direction.x / length, y: direction.y / length };
}

// The grid and grab paths start with the four handles, one point each. A
// handle at infinity (±Infinity in the core) is a direction: a point at the
// center of vision whose bezier handle points along it, so no coordinate in
// the path is infinite (Photoshop loops stroking one, NaNs moving one).
// The center of vision's left handle is the frame reference: up,
// DIRECTION_LENGTH long. Photoshop turns and scales it with the document,
// so readFrame tells a crop, resize or rotation apart whatever made it.
function handleLists(handles) {
  const center = handles.centerOfVision;

  return HANDLE_ORDER.map((handleName) => {
    const point = handles[handleName];
    if (handleName === 'centerOfVision') {
      return [[center.x, center.y, center.x, center.y - DIRECTION_LENGTH, center.x, center.y]];
    }
    if (isFinite(point.x) && isFinite(point.y)) {
      return [[point.x, point.y]];
    }

    const direction = point.direction || infiniteDirection(point);

    return [[center.x, center.y,
      center.x + direction.x * DIRECTION_LENGTH, center.y + direction.y * DIRECTION_LENGTH]];
  });
}

// A handle written as a direction comes back as the ±Infinity point the
// core uses, with its direction; an older path's ±Infinity or NaN anchors
// are read as they are.
function readHandle(pathPoint) {
  const anchor = pathPoint.anchor;
  const handle = pathPoint.rightDirection || anchor;
  const offset = { x: handle[0] - anchor[0], y: handle[1] - anchor[1] };
  const length = Math.hypot(offset.x, offset.y);
  if (!(length > DIRECTION_EPSILON)) {
    return { x: anchor[0], y: anchor[1] };
  }

  const direction = { x: offset.x / length, y: offset.y / length };

  return {
    x: Math.abs(direction.x) > DIRECTION_EPSILON ? signOf(direction.x) * Infinity : anchor[0],
    y: Math.abs(direction.y) > DIRECTION_EPSILON ? signOf(direction.y) * Infinity : anchor[1],
    direction,
  };
}

// The frame reference of a grid path's center of vision: { scale, angle }
// (radians, clockwise on screen) since it was drawn; null in a path drawn
// before it existed.
function readFramePoint(pathPoint) {
  const [anchorX, anchorY] = pathPoint.anchor;
  const left = pathPoint.leftDirection || pathPoint.anchor;
  const offset = { x: left[0] - anchorX, y: left[1] - anchorY };
  const length = Math.hypot(offset.x, offset.y);
  if (!(length > DIRECTION_EPSILON)) {
    return null;
  }

  return { scale: length / DIRECTION_LENGTH, angle: Math.atan2(offset.x, -offset.y) };
}

// A curved grid's path has a fifth sub path, its lens: one point at the
// center of vision whose handles hold k and the field of view. The left
// handle points up, DIRECTION_LENGTH long; the right one is
// (k, FoV / π) in that length, across and down from it. Read in the left
// handle's own frame, a crop, resize or rotation keeps both values.
// Returns the sub path: a list of one point.
function lensList(centerOfVision, curveK, fovRadians) {
  const { x: centerX, y: centerY } = centerOfVision;

  return [[centerX, centerY, centerX, centerY - DIRECTION_LENGTH,
    centerX + curveK * DIRECTION_LENGTH, centerY + fovRadians / Math.PI * DIRECTION_LENGTH]];
}

function readLensPoint(pathPoint) {
  const [anchorX, anchorY] = pathPoint.anchor;
  const left = { x: pathPoint.leftDirection[0] - anchorX, y: pathPoint.leftDirection[1] - anchorY };
  const right = { x: pathPoint.rightDirection[0] - anchorX, y: pathPoint.rightDirection[1] - anchorY };
  const length = Math.hypot(left.x, left.y);
  if (!(length > DIRECTION_EPSILON)) {
    return null;
  }

  const across = { x: -left.y / length, y: left.x / length };
  const down = { x: -left.x / length, y: -left.y / length };

  return {
    k: (right.x * across.x + right.y * across.y) / length,
    fovRadians: (right.x * down.x + right.y * down.y) / length * Math.PI,
  };
}

// "Gridz N": the first number no printed layer uses yet.
function freeLayerNumber(usedNumbers) {
  for (let number = 0; number < MAX_PRINTED_LAYERS; number++) {
    if (!usedNumbers.has(String(number))) {
      return number;
    }
  }

  return undefined;
}

function blackColor() {
  return { _obj: 'RGBColor', red: 0, grain: 0, blue: 0 };
}

// The selected path becomes a shape layer: black stroke, no fill.
function shapeFromPathDescriptors(strokeWidth) {
  const color = blackColor();

  return [
    {
      _obj: 'make',
      _target: [{ _ref: 'contentLayer' }],
      using: { _obj: 'contentLayer', type: { _obj: 'solidColorLayer', color } },
    },
    {
      _obj: 'set',
      _target: [{ _ref: 'contentLayer', _enum: 'ordinal', _value: 'targetEnum' }],
      to: {
        _obj: 'shapeStyle',
        strokeStyle: {
          _obj: 'strokeStyle',
          strokeStyleVersion: 2,
          strokeEnabled: true,
          fillEnabled: false,
          strokeStyleLineWidth: { _unit: 'pixelsUnit', _value: strokeWidth },
          strokeStyleLineAlignment: {
            _enum: 'strokeStyleLineAlignment',
            _value: 'strokeStyleAlignCenter',
          },
          strokeStyleContent: { _obj: 'solidColorLayer', color },
        },
      },
    },
  ];
}

/**
 * @param {typeof import('photoshop')} photoshopModule
 * @param {ReturnType<typeof import('./events.js').createEvents>} events
 */
function createPhotoshop(photoshopModule, events) {
  const { app, action, constants } = photoshopModule;
  // Photoshop 24.4+ (24.2 had it in prerelease builds only): without it the
  // grid is the path alone.
  const imaging = photoshopModule.imaging || null;
  let executionContext = null;
  // The history state Gridz added last: its name, document and the state
  // count right after it, to tell whether it is still the newest one.
  let lastStep = null;

  // The modal scope the bridge runs the current call in (history suspension
  // needs its hostControl); null outside one.
  function setContext(context) {
    executionContext = context;
  }

  function hasDocument() {
    return app.documents.length > 0;
  }

  // null with no document open (the panel loads before any).
  function documentId() {
    return hasDocument() ? app.activeDocument.id : null;
  }

  function documentPaths() {
    return app.activeDocument.pathItems;
  }

  // coordinates: [x, y]; [x, y, handleX, handleY] for a point whose
  // bezier handle (rightDirection) carries a direction; or [x, y, inX, inY,
  // outX, outY] for a curve's point with both handles (curved grids).
  function cornerPoint(coordinates) {
    // The UXP types declare PathPointInfo and SubPathInfo as instances, not classes.
    const point = new (/** @type {any} */ (app)).PathPointInfo();
    point.kind = constants.PointKind.CORNERPOINT;
    point.anchor = [coordinates[0], coordinates[1]];
    point.leftDirection = coordinates.length > 4 ? [coordinates[2], coordinates[3]] : point.anchor;
    point.rightDirection = coordinates.length > 4 ? [coordinates[4], coordinates[5]] :
      coordinates.length > 2 ? [coordinates[2], coordinates[3]] : point.anchor;

    return point;
  }

  function openSubPath(pointList) {
    const subPath = new (/** @type {any} */ (app)).SubPathInfo();
    subPath.closed = false;
    subPath.operation = constants.ShapeOperation.SHAPEADD;
    subPath.entireSubPath = pointList.map(cornerPoint);

    return subPath;
  }

  // pointLists: one list of [x, y] per sub path.
  function drawPath(name, pointLists) {
    return documentPaths().add(name, pointLists.map(openSubPath));
  }

  // UXP's getByName throws on some versions and returns null on others: walk.
  function findPath(name) {
    const paths = documentPaths();
    for (let pathIndex = 0; pathIndex < paths.length; pathIndex++) {
      if (paths[pathIndex].name === name) {
        return paths[pathIndex];
      }
    }

    return null;
  }

  function pathNamed(name) {
    const found = findPath(name);
    if (found === null) {
      throw new Error(`Gridz: no path named ${name}`);
    }

    return found;
  }

  function readHandles(name) {
    const subPaths = pathNamed(name).subPathItems;
    const handles = {};
    HANDLE_ORDER.forEach((handleName, handleIndex) => {
      handles[handleName] = readHandle(subPaths[handleIndex].pathPoints[0]);
    });

    return handles;
  }

  function readFrame(name) {
    return readFramePoint(pathNamed(name).subPathItems[0].pathPoints[0]);
  }

  // The lens of a curved grid ({ k, fovRadians }), or null for a straight
  // one: its fifth sub path is then a ray, two points or more.
  function readLens(name) {
    const found = findPath(name);
    const lensIndex = HANDLE_ORDER.length;
    if (found === null || found.subPathItems.length <= lensIndex) {
      return null;
    }

    const points = found.subPathItems[lensIndex].pathPoints;

    return points.length === 1 ? readLensPoint(points[0]) : null;
  }

  function anchorsOf(subPath) {
    const anchors = [];
    for (let pointIndex = 0; pointIndex < subPath.pathPoints.length; pointIndex++) {
      const anchor = subPath.pathPoints[pointIndex].anchor;
      anchors.push({ x: anchor[0], y: anchor[1] });
    }

    return anchors;
  }

  // The first count sub paths (all without count), each as its list of
  // anchors ({x, y}), or null when the path is missing or shorter.
  function readSubPaths(name, count) {
    const found = findPath(name);
    if (found === null) {
      return null;
    }

    const subPaths = found.subPathItems;
    const wanted = count === undefined ? subPaths.length : count;
    if (subPaths.length < wanted) {
      return null;
    }

    const lists = [];
    for (let subPathIndex = 0; subPathIndex < wanted; subPathIndex++) {
      lists.push(anchorsOf(subPaths[subPathIndex]));
    }

    return lists;
  }

  function hasPath(name) {
    return hasDocument() && findPath(name) !== null;
  }

  function removePath(name) {
    pathNamed(name).remove();
  }

  function removePathIfAny(name) {
    const found = findPath(name);
    if (found !== null) {
      found.remove();
    }
  }

  function selectPath(name) {
    pathNamed(name).select();
  }

  function deselectPath(name) {
    pathNamed(name).deselect();
  }

  // The panel listens for these (Observer): same names and data as CEP's
  // events (the panel reads arrays through String(data), as before).
  function dispatch(type, data) {
    events.emit(type, data);
  }

  // UXP gives the document size in pixels whatever the ruler units.
  function canvasSize() {
    if (!hasDocument()) {
      return { width: 0, height: 0 };
    }

    const document = app.activeDocument;

    return { width: Math.round(Number(document.width)), height: Math.round(Number(document.height)) };
  }

  async function setResolution(dotsPerInch) {
    if (!hasDocument() || app.activeDocument.resolution === dotsPerInch) {
      return;
    }

    await app.activeDocument.resizeImage(undefined, undefined, dotsPerInch,
      constants.ResampleMethod.NONE);
  }

  function unitsPreferences() {
    const preferences = app.preferences;

    return preferences && preferences.unitsAndRulers ? preferences.unitsAndRulers : null;
  }

  // Path coordinates follow the ruler units where Photoshop exposes them:
  // switch to pixels for the work, then back to the user's units.
  async function withPixelUnits(work) {
    const units = unitsPreferences();
    if (units === null) {
      return work();
    }

    const rulerUnits = units.rulerUnits;
    units.rulerUnits = constants.RulerUnits.PIXELS;
    try {
      return await work();
    } finally {
      units.rulerUnits = rulerUnits;
    }
  }

  // batchPlay with synchronousExecution answers at once: the UXP types only
  // know the Promise.
  /** @returns {any[]} */
  function playSync(descriptors) {
    return /** @type {any} */ (action.batchPlay(descriptors, SYNC));
  }

  function currentTool() {
    const [result] = playSync([{
      _obj: 'get',
      _target: [
        { _property: 'tool' },
        { _ref: 'application', _enum: 'ordinal', _value: 'targetEnum' },
      ],
    }]);

    return result && result.tool ? result.tool._enum : undefined;
  }

  function selectTool(tool) {
    if (!tool) {
      return;
    }

    action.batchPlay([{ _obj: 'select', _target: [{ _ref: tool }] }], SYNC);
  }

  // Every layer at any depth, groups included, in panel order.
  function allLayers(layers, found) {
    for (let layerIndex = 0; layerIndex < layers.length; layerIndex++) {
      found.push(layers[layerIndex]);
      if (isGroup(layers[layerIndex])) {
        allLayers(layers[layerIndex].layers, found);
      }
    }

    return found;
  }

  function isGroup(layer) {
    return layer.kind === constants.LayerKind.GROUP;
  }

  // One walk over every layer: the numbers "Gridz N ..." layers use, and the
  // first group named groupName.
  function scanLayers(groupName) {
    const scan = { usedNumbers: new Set(), group: undefined };
    allLayers(app.activeDocument.layers, []).forEach((layer) => {
      for (const match of layer.name.matchAll(PRINTED_NUMBER)) {
        scan.usedNumbers.add(match[1]);
      }
      if (scan.group === undefined && isGroup(layer) && layer.name === groupName) {
        scan.group = layer;
      }
    });

    return scan;
  }

  // RGB documents only: the buffer is RGBA.
  function canDrawImage() {
    return Boolean(imaging) && hasDocument() &&
      app.activeDocument.mode === constants.DocumentMode.RGB;
  }

  // name: one of IMAGE_NAMES, the live grid's by default.
  function findImageLayer(name = IMAGE_NAMES.grid) {
    if (!hasDocument()) {
      return undefined;
    }

    return allLayers(app.activeDocument.layers, []).find((layer) => layer.name === name);
  }

  // Photoshop 2026 ignores the DOM's allLocked setter: the lock goes through
  // the Lock All action, the DOM flag kept in step for the getter.
  function setLocked(layer, isLocked) {
    action.batchPlay([{
      _obj: 'applyLocking',
      _target: [{ _ref: 'layer', _id: layer.id }],
      layerLocking: { _obj: 'layerLocking', protectAll: isLocked },
    }], SYNC);
    layer.allLocked = isLocked;
  }

  // The live grid back on top of the stack (a print may have put its group above).
  function keepImageOnTop(layer) {
    const document = app.activeDocument;
    if (document.layers[0] === layer) {
      return;
    }

    setLocked(layer, false);
    layer.move(document.layers[0], constants.ElementPlacement.PLACEBEFORE);
    setLocked(layer, true);
  }

  // Made on top of the stack; the user's selected layers stay selected.
  async function createImageLayer(document, name) {
    const selected = document.activeLayers.slice();
    const layer = await document.createLayer({ name });
    if (document.layers[0] !== layer) {
      layer.move(document.layers[0], constants.ElementPlacement.PLACEBEFORE);
    }
    layer.selected = false;
    selected.forEach((previous) => {
      previous.selected = true;
    });

    return layer;
  }

  // The grid's rays (pointLists, see gridImage.js) as pixels in the image
  // layer name (the live grid's by default; made if missing), in place of
  // what it held. Unlocked for the write, locked again after.
  async function drawImage(pointLists, size, name = IMAGE_NAMES.grid) {
    const pixels = rasterize(pointLists, size.width, size.height);
    const document = app.activeDocument;
    const layer = findImageLayer(name) || await createImageLayer(document, name);
    setLocked(layer, false);
    const options = { width: size.width, height: size.height, components: 4, colorSpace: 'RGB' };
    if (document.colorProfileName) {
      options.colorProfile = document.colorProfileName;
    }
    const imageData = await imaging.createImageDataFromBuffer(pixels, options);
    try {
      await imaging.putPixels({ layerID: layer.id, imageData, replace: true });
    } finally {
      imageData.dispose();
      setLocked(layer, true);
    }
  }

  function hasImage(name) {
    return findImageLayer(name) !== undefined;
  }

  function setImageVisible(isVisible, name) {
    const layer = findImageLayer(name);
    if (layer && layer.visible !== isVisible) {
      layer.visible = isVisible;
    }
  }

  function removeImageIfAny(name) {
    const layer = findImageLayer(name);
    if (layer) {
      setLocked(layer, false);
      layer.delete();
    }
  }

  // A printed grid: faint, named after its rotations, inside the group of
  // its camera (groupName), selected.
  async function placePrinted(layer, rotationLabel, groupName) {
    layer.opacity = PRINT_LAYER_OPACITY;
    const scan = scanLayers(groupName);
    const number = freeLayerNumber(scan.usedNumbers);
    if (number !== undefined) {
      layer.name = `${GRID_NAME} ${number} ${rotationLabel}`;
    }
    const group = scan.group || await app.activeDocument.createLayerGroup({ name: groupName });
    layer.move(group, constants.ElementPlacement.PLACEINSIDE);
    layer.selected = true;
  }

  // The image layer frozen: a copy no longer tied to the panel, shown even
  // when the grid is hidden, locked like it.
  async function printImage(rotationLabel, groupName) {
    const image = findImageLayer();
    const layer = await image.duplicate();
    setLocked(layer, false);
    layer.visible = true;
    await placePrinted(layer, rotationLabel, groupName);
    setLocked(layer, true);
    keepImageOnTop(image);
  }

  // Without the image layer: the grid path as a shape layer.
  async function printGrid(rotationLabel, groupName) {
    selectPath(PATH_NAMES.grid);
    action.batchPlay(shapeFromPathDescriptors(PRINT_STROKE_WIDTH), SYNC);
    await placePrinted(app.activeDocument.activeLayers[0], rotationLabel, groupName);
    deselectPath(PATH_NAMES.grid);
  }

  // rename(name): the group's new name, or undefined to leave it.
  function renameGroups(rename) {
    allLayers(app.activeDocument.layers, []).filter(isGroup).forEach((group) => {
      const newName = rename(group.name);
      if (newName !== undefined && newName !== group.name) {
        group.name = newName;
      }
    });
  }

  function historyStates(document) {
    return document.historyStates || null;
  }

  function stateId(state) {
    return state ? state.id : undefined;
  }

  // The document shows the newest history state (nothing undone).
  function showsNewestState(document) {
    const states = historyStates(document);

    return stateId(document.activeHistoryState) === stateId(states[states.length - 1]);
  }

  function selectHistoryState(document, state) {
    action.batchPlay([{
      _obj: 'select',
      _target: [{ _ref: 'historyState', _id: state.id }],
    }], SYNC);
  }

  // stepName is the newest history state, the one Gridz added, and the
  // document shows it: nothing happened since.
  function isOwnNewestStep(document, stepName) {
    const states = historyStates(document);
    if (lastStep === null || !states || lastStep.name !== stepName ||
      lastStep.documentId !== document.id || states.length !== lastStep.count || states.length < 2) {
      return false;
    }

    return states[states.length - 1].name === stepName && showsNewestState(document);
  }

  // A preview's step replaces the previous preview while it is still the
  // newest state, and the commit replaces the last preview: a scrub or a live
  // match leaves one step. Anything else on top is never reverted.
  function revertOwnStep(document, replacedName) {
    const states = historyStates(document);
    if (replacedName && isOwnNewestStep(document, replacedName)) {
      selectHistoryState(document, states[states.length - 2]);
    }
  }

  function rememberStep(document, stepName) {
    const states = historyStates(document);
    lastStep = states ? { name: stepName, documentId: document.id, count: states.length } : null;
  }

  // The newest history state now, to fold everything after it into one step
  // later (inHistoryStep's mark). null without a history.
  function historyMark() {
    const document = app.activeDocument;
    const states = historyStates(document);
    if (!states || states.length === 0) {
      return null;
    }

    return { documentId: document.id, count: states.length, name: states[states.length - 1].name };
  }

  // The mark is still in this document's history, nothing is undone, and
  // something came after it.
  function canFoldSince(document, mark) {
    const states = historyStates(document);
    if (!mark || !states || mark.documentId !== document.id || states.length <= mark.count) {
      return false;
    }

    return states[mark.count - 1].name === mark.name && showsNewestState(document);
  }

  // work as one history state named stepName (one Undo reverts it all).
  // replacedName: a Gridz step this one replaces when it is the newest.
  // mark (historyMark): every state after it is replaced instead.
  async function inHistoryStep(stepName, work, replacedName, mark) {
    const document = app.activeDocument;
    const hostControl = executionContext && executionContext.hostControl;
    if (!hostControl || typeof hostControl.suspendHistory !== 'function') {
      await work();
      return;
    }

    if (canFoldSince(document, mark)) {
      selectHistoryState(document, historyStates(document)[mark.count - 1]);
    } else {
      revertOwnStep(document, replacedName);
    }
    const suspension = await hostControl.suspendHistory({ documentID: document.id, name: stepName });
    try {
      await work();
    } finally {
      await hostControl.resumeHistory(suspension, true);
    }
    rememberStep(document, stepName);
  }

  async function alertUser(message) {
    await app.showAlert(message);
  }

  return {
    PATH_NAMES,
    IMAGE_NAMES,
    setContext,
    hasDocument,
    documentId,
    renameGroups,
    inHistoryStep,
    historyMark,
    drawPath,
    handleLists,
    lensList,
    readHandles,
    readLens,
    readFrame,
    readSubPaths,
    hasPath,
    removePath,
    removePathIfAny,
    selectPath,
    deselectPath,
    dispatch,
    canvasSize,
    setResolution,
    withPixelUnits,
    currentTool,
    selectTool,
    printGrid,
    printImage,
    canDrawImage,
    drawImage,
    hasImage,
    setImageVisible,
    removeImageIfAny,
    alertUser,
  };
}

module.exports = { createPhotoshop, PATH_NAMES };
