// Gridz in Photoshop: the one global, `Gridz`, is a Facade the panel calls
// through evalScript ('Gridz.update()'). It keeps the camera the panel last
// sent, runs the core maths (../core) and draws through the Photoshop adapter.
//@include "../../core/geometry.js"
//@include "../../core/rays.js"
//@include "../../core/solve.js"
//@include "photoshop.jsx"

(function (api) {
  var geometry = Gridz.geometry;
  var rays = Gridz.rays;
  var solve = Gridz.solve;
  var photoshop = Gridz.photoshop;
  var PATH_NAMES = photoshop.PATH_NAMES;
  var TARGET_DPI = 72;
  var DRAFT_RAY_COUNT = 16;
  var MATCH_SIDES = ['lVP', 'tVP', 'rVP'];
  var state = {
    rayCount: 72,
    storedTool: false,
    canvas: { width: undefined, height: undefined },
    canvasUnit: undefined,
    grabStart: null,
    camera: {
      centerOfVision: { x: undefined, y: undefined },
      fov: { degrees: undefined, radians: undefined, axis: undefined },
      focalLengthMm: undefined,
      rotation: {
        x: { degrees: undefined, radians: undefined },
        y: { degrees: undefined, radians: undefined },
        z: { degrees: undefined, radians: undefined }
      }
    }
  };

  function coreCamera() {
    var camera = state.camera;

    return {
      centerOfVision: camera.centerOfVision,
      fovRadians: camera.fov.radians,
      rotation: {
        x: camera.rotation.x.radians,
        y: camera.rotation.y.radians,
        z: camera.rotation.z.radians
      }
    };
  }

  function setRotation(axis, radians) {
    state.camera.rotation[axis] = {
      degrees: Math.round(geometry.toDegrees(radians)),
      radians: radians
    };
  }

  function setFov(radians) {
    state.camera.fov.radians = radians;
    state.camera.fov.degrees = Math.round(geometry.toDegrees(radians));
  }

  // A camera solved by the core: every value replaces the panel's.
  function applySolvedCamera(solved) {
    state.canvasUnit = solved.canvasUnit;
    state.camera.centerOfVision = solved.centerOfVision;
    setFov(solved.fovRadians);
    setRotation('x', solved.rotation.x);
    setRotation('y', solved.rotation.y);
    setRotation('z', solved.rotation.z);
  }

  function refreshCanvasUnit() {
    var unit = geometry.canvasUnitFor(state.canvas, state.camera.fov.axis);
    if (unit !== undefined) {
      state.canvasUnit = unit;
    }
  }

  // The panel reads it as [cvx, cvy, fov, rx, ry, rz, axis, height, width].
  function cameraValues() {
    var camera = state.camera;

    return [
      camera.centerOfVision.x, camera.centerOfVision.y, camera.fov.degrees,
      camera.rotation.x.degrees, camera.rotation.y.degrees,
      camera.rotation.z.degrees, camera.fov.axis,
      state.canvas.height, state.canvas.width
    ];
  }

  function sendCamera() {
    photoshop.dispatch('varArray', cameraValues());
  }

  function receiveVars(vars) {
    var camera = state.camera;
    camera.centerOfVision = { x: vars.cvx, y: vars.cvy };
    camera.fov = { degrees: vars.fovDeg, radians: vars.fovRad, axis: vars.fovAxis };
    camera.focalLengthMm = vars.fLengthMm;
    camera.rotation.x = { degrees: vars.rxDeg, radians: vars.rxRad };
    camera.rotation.y = { degrees: vars.ryDeg, radians: vars.ryRad };
    camera.rotation.z = { degrees: vars.rzDeg, radians: vars.rzRad };
  }

  function setFovAxis(axis) {
    state.camera.fov.axis = axis;
  }

  function setRayCount(rayCount) {
    state.rayCount = rayCount;
  }

  function getCanvas() {
    state.canvas = photoshop.canvasSize();
    photoshop.dispatch('canvasArray', [state.canvas.width, state.canvas.height]);
  }

  function vanishingPoints() {
    refreshCanvasUnit();

    return geometry.vanishingPoints(coreCamera(), state.canvasUnit);
  }

  // Strategy per vanishing point: at infinity it draws parallel lines.
  function rayStrategies(points) {
    var rotation = coreCamera().rotation;
    var isLeftAtInfinity = geometry.isAngle(rotation.y, 0) ||
      geometry.isHalfTurn(rotation.y);
    var isTopAtInfinity = geometry.isAngle(rotation.x, 0) ||
      geometry.isHalfTurn(rotation.x);
    var isRightAtInfinity = geometry.isAngle(rotation.y, Math.PI / 2) ||
      geometry.isAngle(rotation.y, -Math.PI / 2);

    return [
      rays.forPoint(points.top, isTopAtInfinity, rotation.z + Math.PI / 2),
      rays.forPoint(points.left, isLeftAtInfinity, rotation.z),
      rays.forPoint(points.right, isRightAtInfinity, rotation.z)
    ];
  }

  // A vanishing point at infinity gets its direction: along the horizon (left,
  // right) or the vertical (top), on the side its infinite coordinates are.
  function setDirection(point, centerOfVision, axis) {
    var side;
    if (isFinite(point.x) && isFinite(point.y)) {
      return;
    }

    side = Math.abs(axis.x) >= Math.abs(axis.y) ?
      (point.x > centerOfVision.x ? 1 : -1) * (axis.x > 0 ? 1 : -1) :
      (point.y > centerOfVision.y ? 1 : -1) * (axis.y > 0 ? 1 : -1);
    point.direction = { x: side * axis.x, y: side * axis.y };
  }

  function withDirections(points) {
    var rotationZ = coreCamera().rotation.z;
    var horizon = { x: Math.cos(rotationZ), y: Math.sin(rotationZ) };
    var vertical = { x: -Math.sin(rotationZ), y: Math.cos(rotationZ) };
    setDirection(points.left, points.centerOfVision, horizon);
    setDirection(points.right, points.centerOfVision, horizon);
    setDirection(points.top, points.centerOfVision, vertical);

    return points;
  }

  // The grid path: the four handles (center of vision, left, top, right; the panel and
  // Grab read them back), then the top, left and right rays.
  function gridPointLists() {
    var points = vanishingPoints();
    var strategies = rayStrategies(points);
    var lists = photoshop.handleLists(withDirections(points));
    var strategyIndex;
    for (strategyIndex = 0; strategyIndex < strategies.length; strategyIndex++) {
      lists = lists.concat(
        strategies[strategyIndex].segments(state.canvas, state.rayCount)
      );
    }

    return lists;
  }

  // Reads the canvas itself: the panel's getCanvas may not have run for this
  // document, and without it only the four handles are drawn. A grid already
  // there is replaced: a second "Gridz" path would make Photoshop ask for a
  // new name.
  function construct() {
    state.canvas = photoshop.canvasSize();
    photoshop.removePathIfAny(PATH_NAMES.grid);
    photoshop.withPixelUnits(function () {
      photoshop.drawPath(PATH_NAMES.grid, gridPointLists());
    });
  }

  var STEPS = {
    preview: 'Gridz: preview',
    redraw: 'Gridz: redraw',
    matchPreview: 'Gridz: match preview',
    match: 'Gridz: match'
  };

  // A value changed in the panel. No grid generated yet: the values only
  // change, Generate draws the grid.
  // One history state per scrub: each draft replaces the previous one, and
  // the update at mouse release replaces the last draft (inHistoryStep).
  function update() {
    if (!photoshop.hasPath(PATH_NAMES.grid)) {
      return;
    }

    photoshop.inHistoryStep(STEPS.redraw, construct, STEPS.preview);
  }

  // While the user scrubs a value: the same grid with few rays, so each
  // redraw is cheap. The chosen density comes back with the next update().
  // No grid generated yet: nothing to preview, the values only change.
  function draft() {
    var rayCount = state.rayCount;
    if (!photoshop.hasPath(PATH_NAMES.grid)) {
      return;
    }

    state.rayCount = DRAFT_RAY_COUNT;
    try {
      photoshop.inHistoryStep(STEPS.preview, construct, STEPS.preview);
    } finally {
      state.rayCount = rayCount;
    }
  }

  function fetchFromPath() {
    var points = photoshop.readHandles(PATH_NAMES.grid);
    getCanvas();
    refreshCanvasUnit();
    applySolvedCamera(geometry.cameraFromGrid(points, state.canvasUnit, coreCamera()));
    sendCamera();
  }

  // The frame events the panel listens to, by kind. 'history' (undo, redo,
  // a history state clicked) follows the frame only when the canvas size changed.
  var FRAME_EVENTS = {
    crop: 'crop',
    canvasSize: 'canvasSize',
    imageSize: 'imageSize',
    rotate: 'rotateEventEnum',
    trim: 'trim',
    revealAll: 'revealAll',
    history: 'select'
  };
  var PERSPECTIVE_GROUP = /^Perspective \[(-?\d+), (-?\d+), (\d+), ([hvk])\]$/;

  function frameEventIds() {
    return photoshop.eventIds(FRAME_EVENTS);
  }

  function isSameCanvas(first, second) {
    return first.width === second.width && first.height === second.height;
  }

  function frameOf(canvas) {
    var camera = state.camera;

    return {
      centerOfVision: { x: camera.centerOfVision.x, y: camera.centerOfVision.y },
      radius: geometry.radiusFor(camera.fov.radians, geometry.canvasUnitFor(canvas, camera.fov.axis)),
      rotationZ: camera.rotation.z.radians
    };
  }

  // "Perspective [cvx, cvy, fov, axis]", the center of vision (px) written as
  // centered %, like the panel shows it.
  function perspectiveName(centerOfVision, fovDegrees, axis, canvas) {
    var centered = geometry.centeredFromPixels(centerOfVision, canvas);

    return 'Perspective [' + Math.round(centered.x) + ', ' + Math.round(centered.y) + ', ' +
      Math.round(fovDegrees) + ', ' + axis + ']';
  }

  // Printed grids' "Perspective [cvx, cvy, fov, axis]" groups, moved like the grid.
  function renamePerspectiveGroups(change, oldCanvas, newCanvas) {
    photoshop.renameGroups(function (name) {
      var match = PERSPECTIVE_GROUP.exec(name);
      var centered;
      var moved;
      if (!match) {
        return undefined;
      }

      centered = { x: parseInt(match[1], 10), y: parseInt(match[2], 10) };
      moved = geometry.reframedPerspective({
        centerOfVision: geometry.pixelsFromCentered(centered, oldCanvas),
        fovRadians: geometry.toRadians(parseInt(match[3], 10)),
        axis: match[4]
      }, change, oldCanvas, newCanvas);

      return perspectiveName(moved.centerOfVision, geometry.toDegrees(moved.fovRadians),
        moved.axis, newCanvas);
    });
  }

  function isFinitePoint(point) {
    return isFinite(point.x) && isFinite(point.y);
  }

  // A handle at infinity is a direction in a path Gridz drew; in one from an
  // older version it is ±Infinity, NaN once Photoshop moved it.
  function hasReadableHandles(handles) {
    var handleNames = ['centerOfVision', 'left', 'top', 'right'];
    var nameIndex;
    for (nameIndex = 0; nameIndex < handleNames.length; nameIndex++) {
      if (isNaN(handles[handleNames[nameIndex]].x) || isNaN(handles[handleNames[nameIndex]].y)) {
        return false;
      }
    }

    return true;
  }

  // A history step (undo, redo) that changed the canvas: a path Gridz drew
  // comes back whole and is read as is (a point at infinity keeps the focal
  // distance); one Photoshop moved keeps the stored camera, at its new center of vision.
  function followHistory(handles, oldCanvasUnit) {
    var previous = coreCamera();
    if (hasReadableHandles(handles)) {
      previous.fovRadians = 2 * Math.atan(state.canvasUnit /
        geometry.radiusFor(previous.fovRadians, oldCanvasUnit));
      applySolvedCamera(geometry.cameraFromGrid(handles, state.canvasUnit, previous));
      return;
    }

    applySolvedCamera(geometry.movedCamera(previous, oldCanvasUnit, state.canvasUnit, {
      centerOfVision: handles.centerOfVision, scale: 1, angle: 0
    }));
  }

  // The document's frame changed (kind: one of FRAME_EVENTS; angleDegrees:
  // the event's turn, clockwise, for a rotation or a straightened crop).
  // Photoshop moved the grid path with it (and turns the ±Infinity points of
  // older paths into NaN): only the center of vision is read back, rotations stay,
  // the focal distance scales with the image. The grid is redrawn on the new
  // canvas and printed grids' group names follow, in one history step.
  // Returns the camera values for the panel, or '' when nothing changed.
  function reframe(kind, angleDegrees) {
    var oldCanvas = state.canvas;
    var oldCanvasUnit;
    var newCanvas;
    var before;
    var handles;
    if (app.documents.length == 0 || !photoshop.hasPath(PATH_NAMES.grid) ||
      oldCanvas.width === undefined || state.camera.fov.radians === undefined) {
      return '';
    }

    // Same size: nothing moved (an Image Size that only changed the
    // resolution, like Gridz's own 72 dpi on each document switch), so no
    // redraw and no layer walk.
    newCanvas = photoshop.canvasSize();
    if (isSameCanvas(oldCanvas, newCanvas) && (kind === 'history' || kind === 'trim' ||
      kind === 'revealAll' || kind === 'imageSize')) {
      return '';
    }

    handles = photoshop.readHandles(PATH_NAMES.grid);
    if (!isFinitePoint(handles.centerOfVision)) {
      return '';
    }

    before = frameOf(oldCanvas);
    oldCanvasUnit = geometry.canvasUnitFor(oldCanvas, state.camera.fov.axis);
    state.canvas = newCanvas;
    refreshCanvasUnit();
    if (kind === 'history') {
      followHistory(handles, oldCanvasUnit);
      return cameraValues().join(',');
    }

    applySolvedCamera(geometry.movedCamera(coreCamera(), oldCanvasUnit, state.canvasUnit, {
      centerOfVision: handles.centerOfVision,
      scale: kind === 'imageSize' ? newCanvas.width / oldCanvas.width : 1,
      angle: geometry.toRadians(Number(angleDegrees) || 0)
    }));
    photoshop.inHistoryStep('Gridz: follow new frame', function () {
      construct();
      renamePerspectiveGroups(geometry.frameChange(before, frameOf(newCanvas)),
        oldCanvas, newCanvas);
    });

    return cameraValues().join(',');
  }

  // Each side: a point the user drew, or where their two lines cross.
  function matchPoints() {
    var points = {};
    var sideIndex;
    var drawn;
    for (sideIndex = 0; sideIndex < MATCH_SIDES.length; sideIndex++) {
      drawn = photoshop.readMatchPath(PATH_NAMES[MATCH_SIDES[sideIndex]]);
      if (drawn === null) {
        return null;
      }
      points[MATCH_SIDES[sideIndex]] = drawn.point ||
        solve.linesCrossing(drawn.lines[0], drawn.lines[1]);
    }

    return { left: points.lVP, top: points.tVP, right: points.rVP };
  }

  function perspectiveMatch() {
    var points = matchPoints();
    var centerOfVision;
    if (points === null) {
      alert('Invalid pathItems');
      return;
    }

    centerOfVision = solve.matchCenterOfVision(points);
    if (centerOfVision.error) {
      alert(centerOfVision.error);
      return;
    }

    getCanvas();
    refreshCanvasUnit();
    applySolvedCamera(solve.matchCamera(points, centerOfVision, state.canvasUnit));
    sendCamera();
    construct();
  }

  function grabInit() {
    photoshop.removePathIfAny(PATH_NAMES.grab);
    state.grabStart = photoshop.readHandles(PATH_NAMES.grid);
    photoshop.drawPath(PATH_NAMES.grab, photoshop.handleLists(state.grabStart));
    photoshop.selectTool('penTool');
  }

  // Grab works from the degrees the panel shows for rz, not the radians.
  function grabCamera() {
    var camera = coreCamera();
    camera.rotation.z = geometry.toRadians(state.camera.rotation.z.degrees);
    camera.radius = vanishingPoints().radius;

    return camera;
  }

  function applyGrab(result) {
    var axisIndex;
    state.camera.centerOfVision = result.centerOfVision;
    state.camera.rotation.x.radians = result.rotation.x;
    state.camera.rotation.y.radians = result.rotation.y;
    state.camera.rotation.z.radians = result.rotation.z;
    for (axisIndex = 0; axisIndex < result.changedAxes.length; axisIndex++) {
      setRotation(result.changedAxes[axisIndex], result.rotation[result.changedAxes[axisIndex]]);
    }
  }

  function endGrab(isDone) {
    photoshop.dispatch('grabExit', isDone);
    photoshop.removePath(PATH_NAMES.grab);
  }

  function grab() {
    var camera = grabCamera();
    var result = solve.grab(camera, state.grabStart, photoshop.readHandles(PATH_NAMES.grab));
    if (result.isUnchanged) {
      endGrab(true);
      return;
    }
    if (result.error) {
      alert(result.error);
      endGrab(false);
      grabInit();
      return;
    }

    applyGrab(result);
    sendCamera();
    update();
    photoshop.removePath(PATH_NAMES.grab);
    photoshop.dispatch('grabExit', true);
  }

  function gridCheck() {
    photoshop.dispatch('gridExists', photoshop.hasPath(PATH_NAMES.grid));
  }

  function sendDocId() {
    photoshop.dispatch('docId', app.activeDocument.id);
  }

  function setResolution() {
    photoshop.setResolution(TARGET_DPI);
  }

  function deleteGrid() {
    photoshop.removePath(PATH_NAMES.grid);
  }

  function deleteVPs() {
    photoshop.removePathIfAny(PATH_NAMES.lVP);
    photoshop.removePathIfAny(PATH_NAMES.tVP);
    photoshop.removePathIfAny(PATH_NAMES.rVP);
    photoshop.removePathIfAny(PATH_NAMES.bVP);
  }

  // Grids of one camera share a group: "Perspective [cvx, cvy, fov, axis]".
  function perspectiveGroupName() {
    var camera = state.camera;

    return perspectiveName(camera.centerOfVision, camera.fov.degrees, camera.fov.axis,
      state.canvas);
  }

  function printGrid() {
    var rotation = state.camera.rotation;
    photoshop.printGrid('[' + Math.round(rotation.x.degrees) + ',' +
      Math.round(rotation.y.degrees) + ',' + Math.round(rotation.z.degrees) + ']',
    perspectiveGroupName());
  }

  function hideGrid() {
    photoshop.deselectPath(PATH_NAMES.grid);
  }

  function revealGrid() {
    photoshop.selectPath(PATH_NAMES.grid);
  }

  // side: 'lVP', 'tVP' or 'rVP'.
  function selectMatchPath(side) {
    photoshop.selectOrCreatePath(PATH_NAMES[side]);
  }

  function deselectMatchPaths() {
    photoshop.deselectPath(PATH_NAMES.lVP);
    photoshop.deselectPath(PATH_NAMES.rVP);
    photoshop.deselectPath(PATH_NAMES.tVP);
  }

  // The Perspective Match slots holding a usable path (a point or two
  // lines), as "lVP,rVP": the panel ticks them and enables Match on all three.
  function filledMatchSlots() {
    var filled = [];
    var sideIndex;
    for (sideIndex = 0; sideIndex < MATCH_SIDES.length; sideIndex++) {
      if (photoshop.readMatchPath(PATH_NAMES[MATCH_SIDES[sideIndex]]) !== null) {
        filled.push(MATCH_SIDES[sideIndex]);
      }
    }

    return filled.join(',');
  }

  function clearMatchPath(side) {
    if (!photoshop.hasPath(PATH_NAMES[side])) {
      return;
    }

    photoshop.removePath(PATH_NAMES[side]);
    photoshop.drawPath(PATH_NAMES[side], []);
  }

  // The user's tool, kept while Grab or Perspective Match use the pen.
  function storeTool() {
    state.storedTool = photoshop.currentTool();
  }

  function restoreTool() {
    photoshop.selectTool(state.storedTool);
  }

  function forgetTool() {
    state.storedTool = false;
  }

  api.receiveVars = receiveVars;
  api.setFovAxis = setFovAxis;
  api.setRayCount = setRayCount;
  api.getCanvas = getCanvas;
  api.construct = construct;
  api.update = update;
  api.draft = draft;
  api.fetchFromPath = fetchFromPath;
  api.frameEventIds = frameEventIds;
  api.reframe = reframe;
  api.perspectiveMatch = perspectiveMatch;
  api.grabInit = grabInit;
  api.grab = grab;
  api.gridCheck = gridCheck;
  api.sendDocId = sendDocId;
  api.setResolution = setResolution;
  api.deleteGrid = deleteGrid;
  api.deleteVPs = deleteVPs;
  api.printGrid = printGrid;
  api.hideGrid = hideGrid;
  api.revealGrid = revealGrid;
  api.selectMatchPath = selectMatchPath;
  api.deselectMatchPaths = deselectMatchPaths;
  api.clearMatchPath = clearMatchPath;
  api.filledMatchSlots = filledMatchSlots;
  api.storeTool = storeTool;
  api.selectTool = photoshop.selectTool;
  api.restoreTool = restoreTool;
  api.forgetTool = forgetTool;

  setResolution();
}(Gridz));
