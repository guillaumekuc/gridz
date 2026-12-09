// Gridz in Photoshop (UXP): the Facade the panel calls through the bridge
// (bridge.call('update')). It keeps the camera the panel last sent, runs the
// core maths (core.js, built from ../../core) and draws through the UXP
// adapter (photoshop.js). The fork of Host/gridz.jsx (CEP 2.0): same
// functions and answers, async wherever Photoshop is (history steps, layer
// groups, alerts), so each panel call returns a promise.
// core: { geometry, rays, curves, solve }; photoshop: createPhotoshop(...).
const { createCurvedGrid } = require('./curvedGrid.js');
const { createPerspectiveGroups } = require('./perspectiveGroups.js');

function createGridz(core, photoshop) {
  const { geometry, rays, curves, solve } = core;
  const curvedGrid = createCurvedGrid(core, photoshop);
  const perspectiveGroups = createPerspectiveGroups(core.geometry, photoshop);
  const PATH_NAMES = photoshop.PATH_NAMES;
  const TARGET_DPI = 72;
  const DRAFT_RAY_COUNT = 16;
  // Below this, a frame reference or center of vision has not moved.
  const FRAME_EPSILON = 1e-3;
  // Rays per vanishing point: even (half of them cover 180°), capped so a
  // dense grid never slows Photoshop down.
  const RAY_COUNT_RANGE = { min: 32, max: 192 };
  const state = {
    rayCount: 64,
    // Curvature (docs/05): 1 straight, ½ stereographic, 0 equidistant fisheye.
    curveK: 1,
    storedTool: false,
    canvas: { width: undefined, height: undefined },
    canvasUnit: undefined,
    grabStart: null,
    guidesSignature: '',
    centerMode: 'orthocenter',
    matchView: 'guides',
    liveMark: null,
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
    let camera = state.camera;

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

  // Returns the unit, refreshed.
  function refreshCanvasUnit() {
    let unit = geometry.canvasUnitFor(state.canvas, state.camera.fov.axis);
    if (unit !== undefined) {
      state.canvasUnit = unit;
    }

    return state.canvasUnit;
  }

  // The panel shows the curvature as 0-100 % (1 - k).
  function curvaturePercent() {
    return Math.round((1 - state.curveK) * 100);
  }

  function setCurvaturePercent(percent) {
    let value = Number(percent);
    if (!isFinite(value)) {
      return;
    }

    state.curveK = 1 - Math.max(0, Math.min(100, value)) / 100;
  }

  // The panel reads it as [cvx, cvy, fov, rx, ry, rz, axis, height, width],
  // then the curvature when curved (none reads as 0 %, as CEP sends it).
  function cameraValues() {
    let camera = state.camera;
    let values = [
      camera.centerOfVision.x, camera.centerOfVision.y, camera.fov.degrees,
      camera.rotation.x.degrees, camera.rotation.y.degrees,
      camera.rotation.z.degrees, camera.fov.axis,
      state.canvas.height, state.canvas.width
    ];

    return curves.isStraight(state.curveK) ? values : values.concat(curvaturePercent());
  }

  function sendCamera() {
    photoshop.dispatch('varArray', cameraValues());
  }

  function receiveVars(vars) {
    let camera = state.camera;
    camera.centerOfVision = { x: vars.cvx, y: vars.cvy };
    camera.fov = { degrees: vars.fovDeg, radians: vars.fovRad, axis: vars.fovAxis };
    camera.focalLengthMm = vars.fLengthMm;
    camera.rotation.x = { degrees: vars.rxDeg, radians: vars.rxRad };
    camera.rotation.y = { degrees: vars.ryDeg, radians: vars.ryRad };
    camera.rotation.z = { degrees: vars.rzDeg, radians: vars.rzRad };
    if (vars.curvature !== undefined) {
      setCurvaturePercent(vars.curvature);
    }
  }

  function setFovAxis(axis) {
    state.camera.fov.axis = axis;
  }

  function setRayCount(rayCount) {
    let count = 2 * Math.round(Number(rayCount) / 2);
    if (!isFinite(count)) {
      return;
    }

    state.rayCount = Math.max(RAY_COUNT_RANGE.min, Math.min(RAY_COUNT_RANGE.max, count));
  }

  function getCanvas() {
    state.canvas = photoshop.canvasSize();
    photoshop.dispatch('canvasArray', [state.canvas.width, state.canvas.height]);
  }

  function vanishingPoints() {
    refreshCanvasUnit();

    return geometry.vanishingPoints(coreCamera(), state.canvasUnit);
  }

  // Strategy per vanishing point: at infinity it draws parallel lines along
  // the direction the core gives it.
  function rayStrategy(point) {
    let direction;
    if (geometry.isFinitePoint(point)) {
      return rays.forPoint(point, false);
    }

    direction = geometry.directionOf(point);

    return rays.forPoint(point, true, Math.atan2(direction.y, direction.x));
  }

  function rayStrategies(points) {
    return [rayStrategy(points.top), rayStrategy(points.left), rayStrategy(points.right)];
  }

  // The top, left and right rays.
  function rayPointLists(points) {
    let strategies = rayStrategies(points);
    let lists = [];
    let strategyIndex;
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
  // The grid path holds the controls: the four handles (center of vision,
  // left, top, right; the panel, Grab, undo and frame changes read them
  // back), then a curved grid's lens. With the Imaging API the rays go
  // straight into a locked image layer, which is what shows; without it
  // (or outside RGB) they are drawn in the path after the controls.
  // { controls, rays, lines }: sub path lists, lines for the image layer.
  function gridLists() {
    let points = vanishingPoints();
    let rayLists;
    if (!curves.isStraight(state.curveK)) {
      return curvedGrid.gridLists(coreCamera(), state.canvasUnit, state.curveK, state.canvas, state.rayCount);
    }

    rayLists = rayPointLists(points);

    return { controls: photoshop.handleLists(points), rays: rayLists, lines: rayLists };
  }

  // A draft over the image layer: only the pixels change. The grid path
  // keeps the last full grid's controls until the update at release redraws
  // it (nothing reads it during a scrub), which saves its removal, the
  // ruler-unit switch, its rebuild and deselection on every draft. No path
  // or no image layer yet: the whole grid, as construct.
  async function constructDraft() {
    if (!photoshop.canDrawImage() || !photoshop.hasImage() || !photoshop.hasPath(PATH_NAMES.grid)) {
      await construct();
      return;
    }

    state.canvas = photoshop.canvasSize();
    await photoshop.drawImage(gridLists().lines, state.canvas);
  }

  async function construct() {
    let isImage = photoshop.canDrawImage();
    state.canvas = photoshop.canvasSize();
    photoshop.removePathIfAny(PATH_NAMES.grid);
    const lists = await photoshop.withPixelUnits(async function () {
      const drawn = gridLists();
      photoshop.drawPath(PATH_NAMES.grid, isImage ? drawn.controls : drawn.controls.concat(drawn.rays));

      return drawn;
    });
    if (!isImage) {
      return;
    }
    await photoshop.drawImage(lists.lines, state.canvas);
    photoshop.deselectPath(PATH_NAMES.grid);
  }

  const STEPS = {
    preview: 'Gridz: preview',
    redraw: 'Gridz: redraw',
    matchPreview: 'Gridz: match preview',
    match: 'Gridz: match',
    guides: 'Gridz: guides',
    print: 'Gridz: print', generate: 'Gridz: generate', remove: 'Gridz: delete'
  };

  // Generate and Delete: one history step each, like Gridz's other steps.
  async function generate() {
    await photoshop.inHistoryStep(STEPS.generate, construct);
  }

  // A value changed in the panel. No grid generated yet: the values only
  // change, Generate draws the grid.
  // One history state per scrub: each draft replaces the previous one, and
  // the update at mouse release replaces the last draft (inHistoryStep).
  async function update() {
    if (!photoshop.hasPath(PATH_NAMES.grid)) {
      return;
    }

    await photoshop.inHistoryStep(STEPS.redraw, construct, STEPS.preview);
  }

  // While the user scrubs a value: the same grid with few rays, so each
  // redraw is cheap. The chosen density comes back with the next update().
  // No grid generated yet: nothing to preview, the values only change.
  async function draft() {
    let rayCount = state.rayCount;
    if (!photoshop.hasPath(PATH_NAMES.grid)) {
      return;
    }

    state.rayCount = DRAFT_RAY_COUNT;
    try {
      await photoshop.inHistoryStep(STEPS.preview, constructDraft, STEPS.preview);
    } finally {
      state.rayCount = rayCount;
    }
  }

  // While the density is scrubbed: the grid at that density, as a preview
  // step the next one (or the update at release) replaces.
  async function draftDensity() {
    if (!photoshop.hasPath(PATH_NAMES.grid)) {
      return;
    }

    await photoshop.inHistoryStep(STEPS.preview, constructDraft, STEPS.preview);
  }

  // The camera a grid path draws, its curvature set (curvedGrid.js).
  // radius: a curved grid's focal distance when drawn, if the canvas
  // changed since. null when it cannot be read.
  function cameraFromPath(handles, previous, radius) {
    let read = curvedGrid.cameraFromPath(handles, previous, state.canvasUnit, radius);
    if (read === null) {
      return null;
    }

    state.curveK = read.curveK;

    return read.camera;
  }

  function fetchFromPath() {
    let points = photoshop.readHandles(PATH_NAMES.grid);
    let solved;
    getCanvas();
    refreshCanvasUnit();
    solved = cameraFromPath(points, coreCamera());
    if (solved !== null) {
      applySolvedCamera(solved);
    }
    sendCamera();
  }

  // The frame events the panel listens to, by kind. 'history' (undo, redo,
  // a history state clicked) follows the frame when the canvas size changed,
  // else the grid path (an undone redraw brings its values back).
  const FRAME_EVENTS = {
    crop: 'crop',
    canvasSize: 'canvasSize',
    imageSize: 'imageSize',
    rotate: 'rotateEventEnum',
    trim: 'trim',
    revealAll: 'revealAll',
    history: 'select'
  };

  // UXP listens by event name (action.addNotificationListener), not id.
  function frameEvents() {
    return { ...FRAME_EVENTS };
  }

  function isSameCanvas(first, second) {
    return first.width === second.width && first.height === second.height;
  }

  function frameOf(canvas) {
    let camera = state.camera;

    return {
      centerOfVision: { x: camera.centerOfVision.x, y: camera.centerOfVision.y },
      radius: geometry.radiusFor(camera.fov.radians, geometry.canvasUnitFor(canvas, camera.fov.axis)),
      rotationZ: camera.rotation.z.radians
    };
  }

  function isFinitePoint(point) {
    return isFinite(point.x) && isFinite(point.y);
  }

  // A handle at infinity is a direction in a path Gridz drew; in one from an
  // older version it is ±Infinity, NaN once Photoshop moved it.
  function hasReadableHandles(handles) {
    let handleNames = ['centerOfVision', 'left', 'top', 'right'];
    let nameIndex;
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
    let previous = coreCamera();
    let lens = photoshop.readLens(PATH_NAMES.grid);
    let solved = null;
    if (lens === null) {
      previous.fovRadians = 2 * Math.atan(state.canvasUnit / geometry.radiusFor(previous.fovRadians, oldCanvasUnit));
    }
    if (hasReadableHandles(handles)) {
      solved = cameraFromPath(handles, previous, lens && curves.radiusFor(lens.fovRadians, oldCanvasUnit, lens.k));
    }
    if (solved !== null) {
      applySolvedCamera(solved);
      return;
    }

    applySolvedCamera(geometry.movedCamera(previous, oldCanvasUnit, state.canvasUnit, {
      centerOfVision: handles.centerOfVision, scale: 1, angle: 0
    }));
  }

  // The camera a solved one would draw, rounded past what a redraw changes:
  // a grid read back from the path it drew compares equal.
  function cameraKey(camera) {
    function rounded(value, scale) {
      return Math.round(value * scale);
    }

    return [
      rounded(camera.centerOfVision.x, 100), rounded(camera.centerOfVision.y, 100),
      rounded(camera.fovRadians, 1e6), rounded(camera.rotation.x, 1e6),
      rounded(camera.rotation.y, 1e6), rounded(camera.rotation.z, 1e6)
    ].join(',');
  }

  // A history step that kept the canvas (undo or redo of a redraw, a state
  // clicked): the grid path may now hold another camera than the panel's,
  // read back as it is. '' when it draws the camera already there (Gridz's
  // own steps while scrubbing or dragging) or cannot be read.
  function followGridHistory() {
    let handles = photoshop.readHandles(PATH_NAMES.grid);
    let before = { camera: coreCamera(), curveK: state.curveK };
    let solved;
    if (!hasReadableHandles(handles)) {
      return '';
    }

    solved = cameraFromPath(handles, before.camera);
    if (!solved || !solved.centerOfVision || !isFinitePoint(solved.centerOfVision) || !(solved.fovRadians > 0) ||
      (cameraKey(solved) === cameraKey(before.camera) && state.curveK === before.curveK)) {
      state.curveK = before.curveK;
      return '';
    }

    applySolvedCamera(solved);

    return cameraValues().join(',');
  }

  // How the frame moved: { scale, angle } (radians, clockwise). From the
  // event (kind, angleDegrees), or for 'frame' (a change seen by the panel's
  // watcher, whatever made it) from the grid path's frame reference; a path
  // without one is read as a crop.
  function frameMove(kind, angleDegrees, oldCanvas, newCanvas) {
    let reference = kind === 'frame' ? photoshop.readFrame(PATH_NAMES.grid) : null;
    if (reference !== null) {
      return reference;
    }

    return {
      scale: kind === 'imageSize' ? newCanvas.width / oldCanvas.width : 1,
      angle: geometry.toRadians(Number(angleDegrees) || 0)
    };
  }

  // Same canvas size: a half turn, or nothing (a step that moved no frame).
  function hasFrameMoved(move, centerOfVision) {
    let stored = state.camera.centerOfVision;

    return Math.abs(move.scale - 1) > FRAME_EPSILON || Math.abs(move.angle) > FRAME_EPSILON ||
      Math.hypot(centerOfVision.x - stored.x, centerOfVision.y - stored.y) > FRAME_EPSILON;
  }

  // The document's frame changed (kind: one of FRAME_EVENTS, or 'frame'; angleDegrees:
  // the event's turn, clockwise, for a rotation or a straightened crop).
  // Photoshop moved the grid path with it (and turns the ±Infinity points of
  // older paths into NaN): only the center of vision is read back, rotations stay,
  // the focal distance scales with the image. The grid is redrawn on the new
  // canvas and printed grids' group names follow, in one history step.
  // Returns the camera values for the panel, or '' when nothing changed.
  async function reframe(kind, angleDegrees) {
    let oldCanvas = state.canvas;
    let oldCanvasUnit;
    let newCanvas;
    let before;
    let handles;
    let move;
    if (!photoshop.hasDocument() || !photoshop.hasPath(PATH_NAMES.grid) ||
      oldCanvas.width === undefined || state.camera.fov.radians === undefined) {
      return '';
    }

    // Same size: nothing moved (an Image Size that only changed the
    // resolution, like Gridz's own 72 dpi on each document switch), so no
    // redraw and no layer walk.
    newCanvas = photoshop.canvasSize();
    if (isSameCanvas(oldCanvas, newCanvas) && kind === 'history') {
      return followGridHistory();
    }
    if (isSameCanvas(oldCanvas, newCanvas) && (kind === 'trim' ||
      kind === 'revealAll' || kind === 'imageSize')) {
      return '';
    }

    handles = photoshop.readHandles(PATH_NAMES.grid);
    move = frameMove(kind, angleDegrees, oldCanvas, newCanvas);
    if (!isFinitePoint(handles.centerOfVision) || (kind === 'frame' && isSameCanvas(oldCanvas, newCanvas) &&
      !hasFrameMoved(move, handles.centerOfVision))) {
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
      centerOfVision: handles.centerOfVision, scale: move.scale, angle: move.angle
    }));
    await photoshop.inHistoryStep('Gridz: follow new frame', async function () {
      await construct();
      perspectiveGroups.rename(geometry.frameChange(before, frameOf(newCanvas)), oldCanvas, newCanvas);
    });

    return cameraValues().join(',');
  }

  // Perspective Match: one pair of guide lines per vanishing point, numbered
  // VP 1, VP 2, VP 3 (the left, right and top families). The guides path
  // holds the pairs in that order, so changing the count keeps the first
  // ones. The preview (a draft grid) is a path of its own.
  const MATCH_SIDES_BY_COUNT = { 1: ['left'], 2: ['left', 'right'], 3: ['left', 'right', 'top'] };
  // Where the center of vision is: the orthocentre (3 vanishing points, the
  // only choice there: a set center would over-determine the camera), the
  // canvas midpoint, or manual (1 or 2 points): a one-point sub path after
  // the guide pairs, dragged with them.
  const CENTER_MODES = { orthocenter: true, canvas: true, manual: true };
  // The panel's names for VP 1, VP 2 and VP 3, in messages.
  const VP_NAMES = ['Left', 'Right', 'Vertical'];
  const ERRORS = {
    lost: 'a guide line was lost: reset it',
    parallel: 'its two lines are parallel, they meet nowhere'
  };
  // Guides seeded around the canvas center, as fractions of its short side:
  // each pair's distance from the center, the gap between its two lines,
  // half a line's length, and how near the center a point is seeded below.
  const GUIDE_LAYOUT = { distance: 0.28, gap: 0.08, halfLength: 0.12, nearCenter: 0.4 };
  // A vanishing point farther than this many canvas diagonals cannot be
  // seeded with guides that visibly converge: a default turn is used.
  const SEED_MAX_DIAGONALS = 6;
  const SEED_DEGREES = { y: 45, x: 30 };
  const SEED_FOV_DEGREES = 60;

  // Where two guide lines cross; parallel ones meet nowhere: null.
  function crossingOf(lines) {
    let crossing = solve.linesCrossing(lines[0], lines[1]);

    return crossing.x === undefined || !isFinite(crossing.x) || !isFinite(crossing.y) ?
      null : crossing;
  }

  // The guides path there is, as { name, count }, or null.
  function guidesPath() {
    let count;
    for (count = 3; count >= 1; count--) {
      if (photoshop.hasPath(PATH_NAMES['guides' + count])) {
        return { name: PATH_NAMES['guides' + count], count: count };
      }
    }

    return null;
  }

  // Every sub path of a path, each as its list of anchors; [] when missing.
  function allSubPaths(name) {
    return photoshop.readSubPaths(name) || [];
  }

  // Manual center of vision: a point in the guides path, 1 or 2 VPs only.
  function needsCenterPoint(count) {
    return count < 3 && state.centerMode === 'manual';
  }

  // The center of vision point after count pairs in lists, or null.
  function centerPointIn(lists, count) {
    let list = lists[2 * MATCH_SIDES_BY_COUNT[count].length];

    return list && list.length === 1 && isFinitePoint(list[0]) ? list[0] : null;
  }

  // The guide lines (two per vanishing point, VP 1 first), where each pair
  // crosses, each pair's state: 'ok', 'lost' (a line is gone or has more
  // points) or 'parallel', and the manual center of vision point (or null).
  function readGuides(guides) {
    let sides = MATCH_SIDES_BY_COUNT[guides.count];
    let lists = allSubPaths(guides.name);
    let points = {};
    let states = [];
    let pair;
    let sideIndex;
    for (sideIndex = 0; sideIndex < sides.length; sideIndex++) {
      pair = [lists[2 * sideIndex], lists[2 * sideIndex + 1]];
      if (!pair[0] || !pair[1] || pair[0].length !== 2 || pair[1].length !== 2) {
        states.push('lost');
      } else {
        points[sides[sideIndex]] = crossingOf(pair);
        states.push(points[sides[sideIndex]] === null ? 'parallel' : 'ok');
      }
    }

    return {
      count: guides.count,
      points: points,
      lines: lists.slice(0, 2 * sides.length),
      center: centerPointIn(lists, guides.count),
      states: states
    };
  }

  // The center of vision for 1 or 2 vanishing points: the manual point when
  // there is one, else the canvas midpoint.
  function centerGuess(point) {
    if (state.centerMode === 'manual' && point) {
      return point;
    }

    return { x: state.canvas.width / 2, y: state.canvas.height / 2 };
  }

  // The camera from 1, 2 or 3 vanishing points, or { error }. 3: the
  // center of vision is their orthocentre, whatever the mode.
  function solvedMatch(source) {
    let points = source.points;
    let centerOfVision;
    let camera;
    if (source.count === 3) {
      centerOfVision = solve.matchCenterOfVision(points);
      return centerOfVision.error ? centerOfVision :
        solve.matchCamera(points, centerOfVision, state.canvasUnit);
    }
    if (source.count > 1) {
      return solve.matchTwoPoints(points, centerGuess(source.center), state.canvasUnit);
    }

    camera = coreCamera();
    camera.centerOfVision = centerGuess(source.center);

    return solve.matchOnePoint(points.left, camera, state.canvasUnit);
  }

  // The guides read and solved: { states, message, solved }. A state per
  // vanishing point, only whether its guides give a point: 'ok', 'lost' or
  // 'parallel'. Points that fit no camera together: no solved, a message.
  function solveGuides(guides) {
    let read = readGuides(guides);
    let states = read.states;
    let sideIndex;
    let solved;
    for (sideIndex = 0; sideIndex < states.length; sideIndex++) {
      if (ERRORS[states[sideIndex]]) {
        return { read: read, states: states, message: VP_NAMES[sideIndex] + ': ' + ERRORS[states[sideIndex]] };
      }
    }

    state.canvas = photoshop.canvasSize();
    refreshCanvasUnit();
    solved = solvedMatch(read);
    if (solved.error) {
      return { read: read, states: states, message: solved.error };
    }

    return { read: read, states: states, message: '', solved: solved };
  }

  // The guides path's sub paths: the lines, then the center point if any.
  function segmentLists(lines, center) {
    let lists = [];
    let lineIndex;
    for (lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      lists.push([[lines[lineIndex][0].x, lines[lineIndex][0].y],
        [lines[lineIndex][1].x, lines[lineIndex][1].y]]);
    }
    if (center) {
      lists.push([[center.x, center.y]]);
    }

    return lists;
  }

  // The grid's rays without its four handles (one-point sub paths).
  function rayLists(rayCount) {
    let kept = state.rayCount;
    state.rayCount = rayCount;
    try {
      return rayPointLists(vanishingPoints());
    } finally {
      state.rayCount = kept;
    }
  }

  async function drawLines(name, lists) {
    photoshop.removePathIfAny(name);
    await photoshop.withPixelUnits(async function () {
      photoshop.drawPath(name, lists);
    });
  }

  function guidesSignature(guides) {
    let lists = allSubPaths(guides.name);
    let parts = [guides.count, state.centerMode];
    let listIndex;
    let pointIndex;
    for (listIndex = 0; listIndex < lists.length; listIndex++) {
      for (pointIndex = 0; pointIndex < lists[listIndex].length; pointIndex++) {
        parts.push(Math.round(lists[listIndex][pointIndex].x), Math.round(lists[listIndex][pointIndex].y));
      }
      parts.push('|');
    }

    return parts.join(',');
  }

  function unitVector(vector) {
    let length = Math.sqrt(vector.x * vector.x + vector.y * vector.y);

    return length === 0 ? { x: 1, y: 0 } : { x: vector.x / length, y: vector.y / length };
  }

  function offsetBy(point, direction, length) {
    return { x: point.x + direction.x * length, y: point.y + direction.y * length };
  }

  // A guide line turned around the vanishing point onto the nearest ray of
  // the grid (rayAngles, not one in taken), same distance from the point.
  function onGridRay(line, point, rayAngles, taken, halfLength) {
    let middle = { x: (line[0].x + line[1].x) / 2, y: (line[0].y + line[1].y) / 2 };
    let away = { x: middle.x - point.x, y: middle.y - point.y };
    let distance = Math.sqrt(away.x * away.x + away.y * away.y);
    let rayIndex = rays.nearestAngle(rayAngles, Math.atan2(away.y, away.x), taken);
    let along;
    let through;
    if (rayIndex === -1 || distance === 0) {
      return line;
    }

    taken.push(rayIndex);
    along = { x: Math.cos(rayAngles[rayIndex]), y: Math.sin(rayAngles[rayIndex]) };
    if (along.x * away.x + along.y * away.y < 0) {
      along = { x: -along.x, y: -along.y };
    }
    through = offsetBy(point, along, distance);
    // The ends in the line's own order.
    if (along.x * (line[1].x - line[0].x) + along.y * (line[1].y - line[0].y) < 0) {
      along = { x: -along.x, y: -along.y };
    }

    return [offsetBy(through, along, -halfLength), offsetBy(through, along, halfLength)];
  }

  // Two short lines converging at point, around the canvas center on its
  // side (below the point when it is near the center): each pair in its own
  // area, so the pairs never cross. With rayAngles (a grid is there), each
  // line lies on one of its rays.
  function guidePair(point, canvas, rayAngles) {
    let shortSide = Math.min(canvas.width, canvas.height);
    let center = { x: canvas.width / 2, y: canvas.height / 2 };
    let toPoint = { x: point.x - center.x, y: point.y - center.y };
    let isNearCenter = Math.sqrt(toPoint.x * toPoint.x + toPoint.y * toPoint.y) <
      GUIDE_LAYOUT.nearCenter * shortSide;
    let area = isNearCenter ?
      offsetBy(point, { x: 0, y: 1 }, GUIDE_LAYOUT.distance * shortSide) :
      offsetBy(center, unitVector(toPoint), GUIDE_LAYOUT.distance * shortSide);
    let across = unitVector({ x: area.y - point.y, y: point.x - area.x });
    let lines = [];
    let sign;
    let through;
    let along;
    let taken;
    for (sign = -1; sign <= 1; sign += 2) {
      through = offsetBy(area, across, sign * GUIDE_LAYOUT.gap * shortSide);
      along = unitVector({ x: point.x - through.x, y: point.y - through.y });
      lines.push([
        offsetBy(through, along, -GUIDE_LAYOUT.halfLength * shortSide),
        offsetBy(through, along, GUIDE_LAYOUT.halfLength * shortSide)
      ]);
    }
    if (rayAngles) {
      taken = [];
      lines[0] = onGridRay(lines[0], point, rayAngles, taken, GUIDE_LAYOUT.halfLength * shortSide);
      lines[1] = onGridRay(lines[1], point, rayAngles, taken, GUIDE_LAYOUT.halfLength * shortSide);
    }

    return lines;
  }

  function isSeedable(point, canvas) {
    let diagonal = Math.sqrt(canvas.width * canvas.width + canvas.height * canvas.height);

    return isFinitePoint(point) &&
      Math.abs(point.x - canvas.width / 2) < SEED_MAX_DIAGONALS * diagonal &&
      Math.abs(point.y - canvas.height / 2) < SEED_MAX_DIAGONALS * diagonal;
  }

  function areSeedable(points, sides, canvas) {
    let sideIndex;
    for (sideIndex = 0; sideIndex < sides.length; sideIndex++) {
      if (!isSeedable(points[sides[sideIndex]], canvas)) {
        return false;
      }
    }

    return true;
  }

  // Persp. Match works on straight lines: a curved camera is taken at
  // Curvature 0 %, the same focal distance (a field of vision under 180°).
  function straightCamera() {
    let camera = coreCamera();
    camera.fovRadians = curvedGrid.straightFov(camera.fovRadians, refreshCanvasUnit(), state.curveK);

    return camera;
  }

  // The camera the grid there was drawn from (the panel's, kept in step
  // with the path, undo included: reading the path back loses precision on
  // far points), straight, or null without a grid.
  function gridCamera() {
    let camera = straightCamera();

    return photoshop.hasPath(PATH_NAMES.grid) && camera.fovRadians > 0 && camera.centerOfVision &&
      isFinitePoint(camera.centerOfVision) ? camera : null;
  }

  // Every point the count uses is finite (a grid draws rays out of it).
  function areFinite(points, sides) {
    let sideIndex;
    for (sideIndex = 0; sideIndex < sides.length; sideIndex++) {
      if (!isFinitePoint(points[sides[sideIndex]])) {
        return false;
      }
    }

    return true;
  }

  // The camera the guides are seeded from, and whether it is the grid's: a
  // grid there, its own camera when its points are finite, so the guides lie
  // on its rays. Else the panel's values, with a default turn for a
  // vanishing point at infinity or too far to converge visibly.
  function seedCamera(count, canvas) {
    let camera = gridCamera();
    let points;
    if (camera !== null) {
      points = geometry.vanishingPoints(camera, state.canvasUnit);
      if (count === 1 || areFinite(points, MATCH_SIDES_BY_COUNT[count])) {
        return { camera: camera, isGrid: true };
      }
    }
    camera = straightCamera();
    if (!(camera.fovRadians > 0) || !camera.centerOfVision || !isFinitePoint(camera.centerOfVision)) {
      camera = {
        centerOfVision: { x: canvas.width / 2, y: canvas.height / 2 },
        fovRadians: geometry.toRadians(SEED_FOV_DEGREES),
        rotation: { x: 0, y: 0, z: 0 }
      };
    }
    points = geometry.vanishingPoints(camera, state.canvasUnit);
    if (count > 1 && !areSeedable(points, MATCH_SIDES_BY_COUNT[count], canvas)) {
      camera.rotation = {
        x: count === 3 ? geometry.toRadians(SEED_DEGREES.x) : 0,
        y: geometry.toRadians(SEED_DEGREES.y),
        z: camera.rotation.z
      };
    }

    return { camera: camera, isGrid: false };
  }

  // The grid draws rays out of point: it is one of the camera's finite
  // vanishing points.
  function isGridPoint(point, camera) {
    let points = geometry.vanishingPoints(camera, state.canvasUnit);
    let sides = ['left', 'right', 'top'];
    let sideIndex;
    for (sideIndex = 0; sideIndex < sides.length; sideIndex++) {
      if (isFinitePoint(points[sides[sideIndex]]) &&
        Math.abs(points[sides[sideIndex]].x - point.x) < 1e-6 &&
        Math.abs(points[sides[sideIndex]].y - point.y) < 1e-6) {
        return true;
      }
    }

    return false;
  }

  // Seeded guide lines for count vanishing points, VP 1 first.
  function seededLines(count) {
    let sides = MATCH_SIDES_BY_COUNT[count];
    let canvas = photoshop.canvasSize();
    let seed;
    let camera;
    let points;
    let lines = [];
    let sideIndex;
    let point;
    state.canvas = canvas;
    refreshCanvasUnit();
    if (!state.canvasUnit) {
      state.canvasUnit = canvas.width / 2;
    }
    seed = seedCamera(count, canvas);
    camera = seed.camera;
    points = geometry.vanishingPoints(camera, state.canvasUnit);
    // One point: the grid's left one when it is finite (a 1 VP match keeps
    // the camera and moves only that point, so the grid comes back), else
    // the center of vision.
    if (count === 1 && !(seed.isGrid && isFinitePoint(points.left))) {
      points.left = camera.centerOfVision;
    }
    for (sideIndex = 0; sideIndex < sides.length; sideIndex++) {
      point = points[sides[sideIndex]];
      lines = lines.concat(guidePair(point, canvas,
        seed.isGrid && isGridPoint(point, camera) ? rays.fanAngles(point, canvas, state.rayCount) : null));
    }

    return lines;
  }

  // The guides and the preview (and the pen-drawn slots of older versions).
  function removeMatchPaths() {
    ['lVP', 'tVP', 'rVP', 'bVP', 'guides1', 'guides2', 'guides3', 'preview'].forEach(function (key) {
      photoshop.removePathIfAny(PATH_NAMES[key]);
    });
  }

  // The user's tool is kept for restoreTool, unless it is already Direct
  // Selection (the guides shown again).
  function selectWithDirectSelection(name) {
    let tool = photoshop.currentTool();
    photoshop.selectPath(name);
    if (tool === 'directSelectTool') {
      return;
    }

    state.storedTool = state.storedTool || tool;
    photoshop.selectTool('directSelectTool');
  }

  // The path the user is looking at: the guides, or the preview once drawn.
  function showMatchView() {
    let guides = guidesPath();
    if (state.matchView === 'preview' && photoshop.hasPath(PATH_NAMES.preview)) {
      photoshop.selectPath(PATH_NAMES.preview);
      return;
    }
    if (guides !== null) {
      selectWithDirectSelection(guides.name);
    }
  }

  // Where a new manual center point goes: the one there was, else the
  // panel's center of vision, else the canvas midpoint.
  function seededCenter(kept) {
    let center = state.camera.centerOfVision;
    if (kept) {
      return kept;
    }

    return center && isFinitePoint(center) ? center :
      { x: state.canvas.width / 2, y: state.canvas.height / 2 };
  }

  // New guides for count vanishing points in one "guides NVP [Gridz]" path,
  // replacing any other: the pairs kept from lines (a list of guide lines,
  // VP 1 first), the others seeded from the current grid (a default view
  // where it cannot be), then the manual center point when the mode needs
  // it (keptCenter, or seeded). The preview is dropped: it was for the old
  // guides.
  async function writeGuides(count, kept, keptCenter) {
    let lines = seededLines(count);
    let center = needsCenterPoint(count) ? seededCenter(keptCenter) : null;
    let lineIndex;
    for (lineIndex = 0; lineIndex < kept.length && lineIndex < lines.length; lineIndex++) {
      if (kept[lineIndex]) {
        lines[lineIndex] = kept[lineIndex];
      }
    }
    await photoshop.inHistoryStep(STEPS.guides, async function () {
      removeMatchPaths();
      await drawLines(PATH_NAMES['guides' + count], segmentLists(lines, center));
    });
    state.guidesSignature = '';
    state.matchView = 'guides';
    showMatchView();
    // New guides while previewing: the old ones are gone, so Match folds from here.
    if (state.liveMark !== null) {
      liveStart();
    }
  }

  // Lines of the guides there are, two per vanishing point, VP 1 first
  // (a lost line is undefined).
  function currentLines() {
    let guides = guidesPath();
    let lists = guides === null ? [] : allSubPaths(guides.name);
    let lines = [];
    let listIndex;
    for (listIndex = 0; listIndex < lists.length; listIndex++) {
      lines.push(lists[listIndex].length === 2 ? lists[listIndex] : undefined);
    }

    return lines;
  }

  // The manual center point there is, or null.
  function currentCenter() {
    let guides = guidesPath();

    return guides === null ? null : centerPointIn(allSubPaths(guides.name), guides.count);
  }

  function setCenterMode(mode) {
    if (CENTER_MODES[mode]) {
      state.centerMode = mode;
    }
  }

  // The panel's center of vision choice: Manual adds the point to the
  // guides, another choice removes it (both one "Gridz: guides" step).
  async function setMatchCenter(mode) {
    let guides = guidesPath();
    setCenterMode(mode);
    state.guidesSignature = '';
    if (guides !== null && needsCenterPoint(guides.count) !== (currentCenter() !== null)) {
      await writeGuides(guides.count, currentLines(), currentCenter());
    }
  }

  // Persp. Match opened, or the count changed: the guides for count
  // vanishing points, shown (the pairs there are kept, missing ones seeded).
  async function showGuides(count, centerMode) {
    let guides = guidesPath();
    setCenterMode(centerMode);
    state.matchView = 'guides';
    // Solved again on the next preview: the panel's values may have changed.
    state.guidesSignature = '';
    if (guides === null || guides.count !== count ||
      needsCenterPoint(count) !== (currentCenter() !== null)) {
      await writeGuides(count, currentLines(), currentCenter());
      return;
    }

    showMatchView();
  }

  // The reset button of one vanishing point (index 0 for VP 1): its pair
  // seeded again, the others kept.
  async function resetGuide(index) {
    let guides = guidesPath();
    let lines = currentLines();
    if (guides === null) {
      return;
    }

    lines[2 * index] = undefined;
    lines[2 * index + 1] = undefined;
    await writeGuides(guides.count, lines, currentCenter());
  }

  // Preview button: the preview path shown ('preview') or the guides again
  // ('guides').
  function showMatchPath(view) {
    state.matchView = view === 'preview' ? 'preview' : 'guides';
    showMatchView();
  }

  // Leaving Persp. Match: its paths hidden, kept for next time.
  function hideGuides() {
    let guides = guidesPath();
    if (guides !== null) {
      photoshop.deselectPath(guides.name);
    }
    if (photoshop.hasPath(PATH_NAMES.preview)) {
      photoshop.deselectPath(PATH_NAMES.preview);
    }
  }

  // Cancel: the guides and the preview deleted, the history fold forgotten.
  function cancelMatch() {
    liveStop();
    if (!photoshop.hasDocument()) {
      return;
    }

    removeMatchPaths();
    state.guidesSignature = '';
    state.matchView = 'guides';
  }

  // Tools that only move the guides or the view: while one of them is kept,
  // the history since Persp. Match opened holds Gridz previews and path
  // edits only, and Match folds it all into one step.
  const LIVE_TOOLS = new Set(['directSelectTool', 'pathComponentSelectTool', 'penTool', 'freeformPenTool',
    'curvaturePenTool', 'addKnotTool', 'deleteKnotTool', 'convertKnotTool', 'handTool', 'zoomTool', 'rotateTool']);
  const FOLD_DROPPED = 'Another tool was picked: the previews stay in the history';

  // Persp. Match opened (the guides shown): the history from here on folds
  // into Match's one step.
  function liveStart() {
    state.liveMark = !photoshop.hasDocument() ? null : photoshop.historyMark();
  }

  function liveStop() {
    state.liveMark = null;
  }

  // The panel's answer: "states|message|camera|note", states one per
  // vanishing point (see solveGuides), camera the panel's values or ''.
  function matchAnswer(result, note) {
    return [result.states.join(','), result.message,
      result.solved ? cameraValues().join(',') : '', note || ''].join('|');
  }

  // The panel calls it every few hundred ms while Persp. Match is open.
  // Guides moved since the last call (Photoshop updates them at mouse
  // release) or a new center of vision mode: the camera is solved and the
  // preview path redrawn with draft rays, as a preview step the next preview
  // or Match replaces. Returns '' when nothing changed, else matchAnswer.
  async function matchPreview(centerMode) {
    let guides;
    let signature;
    let result;
    let note = '';
    if (!photoshop.hasDocument()) {
      return '';
    }

    setCenterMode(centerMode);
    if (state.liveMark !== null && !LIVE_TOOLS.has(photoshop.currentTool())) {
      liveStop();
      note = FOLD_DROPPED;
    }
    guides = guidesPath();
    if (guides === null) {
      return note ? '|||' + note : '';
    }
    signature = guidesSignature(guides);
    if (signature === state.guidesSignature) {
      return note ? '|||' + note : '';
    }

    state.guidesSignature = signature;
    result = solveGuides(guides);
    if (!result.solved) {
      return matchAnswer(result, note);
    }

    applySolvedCamera(result.solved);
    await photoshop.inHistoryStep(STEPS.matchPreview, async function () {
      await drawLines(PATH_NAMES.preview, rayLists(DRAFT_RAY_COUNT));
    }, STEPS.matchPreview);
    showMatchView();

    return matchAnswer(result, note);
  }

  // Match: the grid drawn from the guides, the guides kept (hidden, for
  // later edits) and the preview deleted, in one step. While the fold holds,
  // that step replaces everything since Persp. Match opened (previews and
  // guide drags); else the last preview.
  async function perspectiveMatch(centerMode) {
    let guides = guidesPath();
    let mark = state.liveMark;
    let result;
    liveStop();
    setCenterMode(centerMode);
    if (guides === null) {
      return '';
    }

    result = solveGuides(guides);
    if (!result.solved) {
      return matchAnswer(result);
    }

    getCanvas();
    refreshCanvasUnit();
    // The guides solve a straight camera: the grid comes out straight.
    state.curveK = 1;
    applySolvedCamera(result.solved);
    sendCamera();
    await photoshop.inHistoryStep(STEPS.match, async function () {
      await drawLines(guides.name, segmentLists(result.read.lines,
        needsCenterPoint(guides.count) ? result.read.center : null));
      photoshop.removePathIfAny(PATH_NAMES.preview);
      await construct();
    }, STEPS.matchPreview, mark);
    state.guidesSignature = guidesSignature(guides);
    state.matchView = 'guides';
    photoshop.deselectPath(guides.name);

    return matchAnswer(result);
  }

  async function grabInit() {
    photoshop.removePathIfAny(PATH_NAMES.grab);
    state.grabStart = photoshop.readHandles(PATH_NAMES.grid);
    photoshop.drawPath(PATH_NAMES.grab, photoshop.handleLists(state.grabStart));
    photoshop.selectTool('penTool');
  }

  // Grab works from the degrees the panel shows for rz, not the radians.
  function grabCamera() {
    let camera = coreCamera();
    camera.rotation.z = geometry.toRadians(state.camera.rotation.z.degrees);
    camera.radius = vanishingPoints().radius;

    return camera;
  }

  function applyGrab(result) {
    let axisIndex;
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

  async function grab() {
    let camera = grabCamera();
    let result = solve.grab(camera, state.grabStart, photoshop.readHandles(PATH_NAMES.grab));
    if (result.isUnchanged) {
      endGrab(true);
      return;
    }
    if (result.error) {
      await photoshop.alertUser(result.error);
      endGrab(false);
      await grabInit();
      return;
    }

    applyGrab(result);
    sendCamera();
    await update();
    photoshop.removePath(PATH_NAMES.grab);
    photoshop.dispatch('grabExit', true);
  }

  function gridCheck() {
    photoshop.dispatch('gridExists', photoshop.hasPath(PATH_NAMES.grid));
  }

  function sendDocId() {
    photoshop.dispatch('docId', photoshop.documentId());
  }

  async function setResolution() {
    await photoshop.setResolution(TARGET_DPI);
  }

  async function deleteGrid() {
    await photoshop.inHistoryStep(STEPS.remove, async function () {
      photoshop.removePath(PATH_NAMES.grid);
      photoshop.removeImageIfAny();
    });
  }

  // Grids of one camera share a group: "Perspective [cvx, cvy, fov, axis]".
  function perspectiveGroupName() {
    let camera = state.camera;

    return perspectiveGroups.name(camera.centerOfVision, camera.fov.degrees, camera.fov.axis,
      state.canvas);
  }

  // The image layer copied when there is one, else the path as a shape
  // layer. One history step.
  async function printGrid() {
    let label = '[' + ['x', 'y', 'z'].map((axis) => Math.round(state.camera.rotation[axis].degrees)) + ']';
    await photoshop.inHistoryStep(STEPS.print, async function () {
      if (photoshop.hasImage()) {
        await photoshop.printImage(label, perspectiveGroupName());
        return;
      }

      await photoshop.printGrid(label, perspectiveGroupName());
    });
  }

  // The image layer when there is one (its path stays hidden), else the path.
  function hideGrid() {
    photoshop.deselectPath(PATH_NAMES.grid);
    photoshop.setImageVisible(false);
  }

  function revealGrid() {
    if (photoshop.hasImage()) {
      photoshop.setImageVisible(true);
      return;
    }

    photoshop.selectPath(PATH_NAMES.grid);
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

  return {
    receiveVars,
    setFovAxis,
    setRayCount,
    getCanvas,
    construct,
    generate,
    update,
    draft,
    draftDensity,
    fetchFromPath,
    frameEvents,
    reframe,
    perspectiveMatch,
    showGuides,
    setMatchCenter,
    resetGuide,
    showMatchPath,
    hideGuides,
    cancelMatch,
    matchPreview,
    liveStart,
    liveStop,
    grabInit,
    grab,
    gridCheck,
    sendDocId,
    setResolution,
    deleteGrid,
    printGrid,
    hideGrid,
    revealGrid,
    storeTool,
    restoreTool,
    forgetTool,
    selectTool: photoshop.selectTool,
  };
}

module.exports = { createGridz };
