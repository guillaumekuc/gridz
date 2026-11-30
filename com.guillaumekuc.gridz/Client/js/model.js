// Panel state and the conversation with the host: what the panel shows
// (center of vision, field of view, rotations), the init sequence on each document,
// grid construction, Grab, Perspective Match, and per-document panel state
// kept in cookies.
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

GridzPanel.state = {
  canvas: { w: 0, h: 0 },
  isPerspectiveMatchClicked: false,
  isInGrabMode: false,
};

GridzPanel.model = (function () {
  // Full-frame (36 x 24 mm) diagonal: the canvas diagonal maps to it, so the
  // focal length is the 35 mm equivalent.
  const FULL_FRAME_DIAGONAL_MM = Math.sqrt(36 * 36 + 24 * 24);
  const DEFAULT_FOV_DEG = 90;
  const LOCK_NAMES = ['cvxLock', 'cvyLock', 'fovLock', 'rxLock', 'ryLock', 'rzLock'];
  const FOV_AXIS_BY_CLASS = { a: 'h', b: 'v', c: 'k' };
  const MATCH_IDS = ['LVP', 'RVP', 'TVP'];
  // Slots each vanishing point count uses; the others are dimmed.
  const SLOTS_BY_COUNT = { 1: ['LVP'], 2: ['LVP', 'RVP'], 3: ['LVP', 'RVP', 'TVP'] };
  const LIVE_POLL_MS = 400;
  const GUIDES_HINT = {
    1: 'Drag the guide ends: both lines toward the vanishing point.',
    2: 'Drag the guide ends: left pair to the left point, right pair to the right one.',
    3: 'Drag the guide ends: left pair, top pair (above), right pair.',
  };
  // Grab button: what it reads and says, before, during and after a retry.
  const GRAB_STATES = {
    idle: { label: 'Grab', tip: 'Move one point of the grid with the pen.' },
    grabbing: {
      label: 'Done',
      tip: 'Move one point with the pen: the center of vision or a vanishing point. Then Done.',
    },
    retry: { label: 'Done', tip: 'Two points moved: move only one, then Done.' },
  };
  const LEADING_SPACES = /^ +/;
  // Host events carry comma-separated values in this order.
  const CAMERA_FIELDS = ['cvx', 'cvy', 'fov', 'rx', 'ry', 'rz', 'axis', 'height', 'width'];
  const CANVAS_FIELDS = ['width', 'height'];
  const FULL_REDRAW = 'Gridz.update()';
  const DRAFT_REDRAW = 'Gridz.draft()';
  // The manifest's Extension Id (this CSInterface.js has no getExtensionID).
  const EXTENSION_ID = 'com.guillaumekuc.gridz.panel';
  const state = GridzPanel.state;
  const centerOfVision = { x: unitOf('#cvx'), y: unitOf('#cvy') };
  const fov = { axis: 'h', unit: inputUnit('#fov') };
  const focalLength = { unit: inputUnit('#fLength') };
  const rotation = { x: unitOf('#rx'), y: unitOf('#ry'), z: unitOf('#rz') };
  let documentId;
  let isRedrawing = false;
  let pendingRedraw = null;
  let matchCount = 3;
  let livePoll = null;
  let isPreviewing = false;

  function inputUnit(selector) {
    return document.querySelector(selector).getAttribute('unit');
  }

  function unitOf(selector) {
    return { unit: inputUnit(selector) };
  }

  function host() {
    return GridzPanel.host;
  }

  function evalHost(script, callback) {
    host().evalScript(script, callback);
  }

  function element(selector) {
    return document.querySelector(selector);
  }

  // A boolean the host sent: CSInterface parses the event data, and
  // Photoshop 2023 turns true and false into 1 and 0 on the way.
  function isTrue(data) {
    return data === true || data === 1 || data === 'true' || data === '1';
  }

  function debug(message) {
    if (GridzPanel.settings.isDebugging) {
      console.log(message);
    }
    if (GridzPanel.settings.isAlerting) {
      alert(message);
    }
  }

  function initDebugMode() {
    element('#inspect').classList.toggle('hidden', !GridzPanel.settings.isInspectButtonShown);
  }

  // Keeps the panel loaded when it is hidden, so its state survives.
  function initPersistent() {
    if (!GridzPanel.settings.isPersistent) {
      return;
    }

    const persistentEvent = new CSEvent('com.adobe.PhotoshopPersistent', 'APPLICATION');
    persistentEvent.extensionId = EXTENSION_ID;
    host().dispatchEvent(persistentEvent);
  }

  // Sensor extent on the FoV axis, 35 mm equivalent: a sensor with the
  // canvas's own aspect whose diagonal is the full-frame one. One sensor for
  // the three axes, so one grid has one focal length whatever the axis.
  function filmFrameFor(axis) {
    const canvas = state.canvas;
    const diagonal = Math.sqrt(Math.pow(canvas.w, 2) + Math.pow(canvas.h, 2));
    if (!diagonal) {
      return FULL_FRAME_DIAGONAL_MM;
    }

    return 2 * canvasUnitFor(axis, false) * FULL_FRAME_DIAGONAL_MM / diagonal;
  }

  function toRadians(degrees) {
    return degrees * Math.PI / 180;
  }

  function toDegrees(radians) {
    return radians * 180 / Math.PI;
  }

  function setResolution() {
    evalHost('Gridz.setResolution()');
    debug('document resolution set to 72dpi');
  }

  function showFor(isGrid) {
    document.querySelectorAll('.whenNoGrid').forEach((item) => {
      item.classList.toggle('hidden', isGrid);
    });
    document.querySelectorAll('.whenGrid').forEach((item) => {
      item.classList.toggle('hidden', !isGrid);
    });
    debug('updated panel state');
  }

  function whenNoGrid() {
    showFor(false);
    element('#visibility').classList.remove('active');
  }

  function whenGrid() {
    showFor(true);
  }

  function hideRevealGrid() {
    if (element('#visibility').classList.contains('active')) {
      evalHost('Gridz.hideGrid()');
      debug('Gridz pathItem deselected');
      return;
    }

    evalHost('Gridz.revealGrid()');
    debug('Gridz pathItem selected');
  }

  function distantHideRevealGrid() {
    if (state.isInGrabMode) {
      return;
    }

    element('#visibility').classList.toggle('active');
    hideRevealGrid();
  }

  function fovAxisFromButton() {
    const button = element('#fovAxis');
    const className = Object.keys(FOV_AXIS_BY_CLASS)
      .find((candidate) => button.classList.contains(candidate));

    return className ? FOV_AXIS_BY_CLASS[className] : fov.axis;
  }

  function fovToF() {
    debug('fov to focal length conversion');
    fov.deg = parseInt(element('#fov').value);
    fov.rad = toRadians(fov.deg);
    if (fov.deg === 0) {
      focalLength.mm = Infinity;
      element('#fLength').value = '∞';
      return;
    }

    focalLength.mm = Math.round(filmFrameFor(fov.axis) / (2 * Math.tan(fov.rad / 2)));
    element('#fLength').value = focalLength.mm + focalLength.unit;
  }

  function fToFov() {
    debug('focal length to fov conversion');
    const value = element('#fLength').value;
    focalLength.mm = value === '∞' ? Infinity : parseInt(value);
    fov.rad = 2 * Math.atan(filmFrameFor(fov.axis) / (2 * focalLength.mm));
    fov.deg = Math.round(toDegrees(fov.rad));
    element('#fov').value = fov.deg + fov.unit;
  }

  // Half the canvas on the FoV axis, px. The diagonal is rounded like the
  // host's, unless isRounded is false.
  function canvasUnitFor(axis, isRounded) {
    const canvas = state.canvas;
    if (axis === 'h') {
      return (1 / 2) * canvas.w;
    }
    if (axis === 'v') {
      return (1 / 2) * canvas.h;
    }

    const half = (1 / 2) * Math.sqrt(Math.pow(canvas.h, 2) + Math.pow(canvas.w, 2));

    return isRounded === false ? half : Math.round(half);
  }

  // The grid stays: the focal distance is kept, and the field of view and
  // focal length shown are the ones for the new axis (across, up, diagonal).
  // To change the grid, type a value.
  function fovAxisHandler() {
    const degrees = parseInt(element('#fov').value);
    const radius = (1 / Math.tan((1 / 2) * toRadians(degrees))) * canvasUnitFor(fov.axis);
    fov.axis = fovAxisFromButton();
    fov.rad = 2 * Math.atan(canvasUnitFor(fov.axis) / radius) || Math.PI / 2;
    fov.deg = Math.round(toDegrees(fov.rad));
    element('#fov').value = fov.deg + fov.unit;
    fovToF();
    syncVars();
  }

  // The field shows a rounded centered % (centeredUnit.js): the px value is
  // only re-read when the field changed, so an unchanged field never moves
  // the center of vision.
  function storeCenterOfVision(axis, selector, side, isUp) {
    const field = element(selector);
    const coordinate = centerOfVision[axis];
    if (field.exactPx !== undefined) {
      coordinate.px = field.exactPx;
    } else if (field.value !== coordinate.shown) {
      coordinate.px = Math.round(GridzPanel.centeredUnit.toPx(parseFloat(field.value), side, isUp));
    }
    delete field.exactPx;
    coordinate.shown = field.value;
  }

  function showCenterOfVision(axis, selector, side, isUp) {
    const coordinate = centerOfVision[axis];
    const percent = Math.round(GridzPanel.centeredUnit.fromPx(coordinate.px, side, isUp));
    coordinate.shown = percent + coordinate.unit;
    element(selector).value = coordinate.shown;
  }

  function storeVars() {
    storeCenterOfVision('x', '#cvx', state.canvas.w, false);
    storeCenterOfVision('y', '#cvy', state.canvas.h, true);
    fov.deg = parseInt(element('#fov').value);
    fov.rad = toRadians(fov.deg);
    fov.axis = fovAxisFromButton();
    focalLength.mm = parseInt(element('#fLength').value);
    ['x', 'y', 'z'].forEach((axis) => {
      rotation[axis].deg = parseInt(element('#r' + axis).value);
      rotation[axis].rad = toRadians(rotation[axis].deg);
    });
    debug('stored panel values into variables');
  }

  function sendVars() {
    const vars = {
      cvx: centerOfVision.x.px,
      cvy: centerOfVision.y.px,
      fovDeg: fov.deg,
      fovRad: fov.rad,
      fovAxis: fov.axis,
      fLengthMm: focalLength.mm,
      rxDeg: rotation.x.deg,
      rxRad: rotation.x.rad,
      ryDeg: rotation.y.deg,
      ryRad: rotation.y.rad,
      rzDeg: rotation.z.deg,
      rzRad: rotation.z.rad,
    };
    evalHost('Gridz.receiveVars(' + JSON.stringify(vars) + ')');
    debug('sent variables to hostScript');
  }

  function syncVars() {
    storeVars();
    sendVars();
  }

  function showValues() {
    showCenterOfVision('x', '#cvx', state.canvas.w, false);
    showCenterOfVision('y', '#cvy', state.canvas.h, true);
    element('#fov').value = fov.deg + fov.unit;
    fovToF();
    element('#rx').value = rotation.x.deg + rotation.x.unit;
    element('#ry').value = rotation.y.deg + rotation.y.unit;
    element('#rz').value = rotation.z.deg + rotation.z.unit;
  }

  function showSettingsTab() {
    element('#perspMatch').classList.add('hidden');
    element('#settings').classList.remove('hidden');
    element('#perspMatchBtn').classList.remove('active');
    element('#settingsBtn').classList.add('active');
  }

  function toNamedFields(data, fields) {
    const values = String(data).split(',');
    const named = {};
    fields.forEach((field, position) => {
      named[field] = values[position];
    });

    return named;
  }

  function displayVarArray(event) {
    debug('varArray received');
    host().removeEventListener('varArray', displayVarArray);
    displayCamera(event.data);
    showSettingsTab();
  }

  function displayCamera(data) {
    const camera = toNamedFields(data, CAMERA_FIELDS);
    centerOfVision.x.px = parseInt(camera.cvx);
    centerOfVision.y.px = parseInt(camera.cvy);
    fov.deg = parseInt(camera.fov);
    rotation.x.deg = parseInt(camera.rx);
    rotation.y.deg = parseInt(camera.ry);
    rotation.z.deg = parseInt(camera.rz);
    fov.axis = camera.axis;
    state.canvas.h = parseInt(camera.height);
    state.canvas.w = parseInt(camera.width);
    showValues();
  }

  // Crop, canvas size, image size, image rotation, trim, reveal all, and
  // history steps: Photoshop moves the grid path with the document, the host
  // reads the camera back on the new canvas and the panel shows it, silently.
  // Event data: "ver1,{json}" or the parsed object, by Photoshop version.
  function eventPayload(data) {
    if (typeof data === 'object' && data !== null) {
      return data;
    }

    const text = String(data);
    try {
      return JSON.parse(text.slice(text.indexOf('{')));
    } catch (unreadable) {
      return null;
    }
  }

  // A history step selected, not a layer or a tool (same "select" event).
  function isHistorySelect(payload) {
    const text = JSON.stringify(payload.eventData || {});

    return text.indexOf('historyState') !== -1 || text.indexOf('HstS') !== -1;
  }

  // Image Rotation and a straightened crop carry their turn in degrees
  // (clockwise), as a number or { _unit, _value } by Photoshop version.
  function eventAngle(payload) {
    const angle = (payload.eventData || {}).angle;
    const degrees = Number(angle && typeof angle === 'object' ? angle._value : angle);

    return isFinite(degrees) ? degrees : 0;
  }

  function initFrameEvents() {
    const extensionId = EXTENSION_ID;
    evalHost('Gridz.frameEventIds()', (result) => {
      const kindById = {};
      String(result).split(',').forEach((pair) => {
        const [kind, id] = pair.split(':');
        if (kind && id) {
          kindById[id] = kind;
        }
      });
      const ids = Object.keys(kindById);
      if (!ids.length) {
        return;
      }

      host().addEventListener('com.adobe.PhotoshopJSONCallback' + extensionId, (event) => {
        const payload = eventPayload(event.data);
        const kind = payload && kindById[String(payload.eventID)];
        if (!kind || state.isInGrabMode || (kind === 'history' && !isHistorySelect(payload))) {
          return;
        }

        evalHost("Gridz.reframe('" + kind + "', " + eventAngle(payload) + ')', (camera) => {
          if (camera && camera !== 'EvalScript error.') {
            debug('frame changed (' + kind + '): ' + camera);
            displayCamera(camera);
          }
        });
      });
      const register = new CSEvent('com.adobe.PhotoshopRegisterEvent', 'APPLICATION');
      register.extensionId = extensionId;
      register.data = ids.join(',');
      host().dispatchEvent(register);
    });
  }

  /*
  The init sequence is async and event-driven:
  1. initGridz (on load and on every documentAfterActivate) asks the host
     whether a "Gridz" path exists -> gridExists.
  2. gridCheckHandler asks for the document id (to key cookies) -> docId.
  3. loadCookies restores locks, axis and visibility, then fires the DOM
     event cookiesLoaded.
  4. fetchOrDefault: grid found -> fetchFromPath (the host reads the panel
     values back from the path, -> varArray); none -> setDefaultValues
     (canvas size -> canvasArray, defaults sent to the host).
  */
  function initGridz() {
    debug('method : initGridz');
    stopLive();
    setResolution();
    host().addEventListener('gridExists', gridCheckHandler);
    evalHost('Gridz.gridCheck()');
    document.querySelectorAll('.vpMatch').forEach((item) => {
      item.classList.remove('active');
      state.isPerspectiveMatchClicked = false;
      evalHost('Gridz.restoreTool()');
    });
    showFilledMatchSlots();
  }

  function gridCheckHandler(event) {
    const isGridThere = event.data;
    debug('gridExists returned : ' + event.data);
    host().removeEventListener('gridExists', gridCheckHandler);
    function fetchOrDefault() {
      document.removeEventListener('cookiesLoaded', fetchOrDefault);
      if (isTrue(isGridThere)) {
        whenGrid();
        fetchFromPath();
      } else {
        whenNoGrid();
        host().addEventListener('canvasArray', setDefaultValues);
        evalHost('Gridz.getCanvas()');
      }
    }
    document.addEventListener('cookiesLoaded', fetchOrDefault);
    host().addEventListener('docId', loadCookies);
    evalHost('Gridz.sendDocId()');
  }

  function setFovAxisButton(className) {
    const button = element('#fovAxis');
    button.classList.remove('a', 'b', 'c');
    button.classList.add(className);
  }

  function setDefaultValues(event) {
    debug('setting default values');
    host().removeEventListener('canvasArray', setDefaultValues);
    const canvas = toNamedFields(event.data, CANVAS_FIELDS);
    state.canvas.w = parseInt(canvas.width);
    state.canvas.h = parseInt(canvas.height);
    centerOfVision.x.px = Math.round(state.canvas.w / 2);
    centerOfVision.y.px = Math.round(state.canvas.h / 2);
    fov.deg = DEFAULT_FOV_DEG;
    fov.rad = toRadians(fov.deg);
    fov.axis = 'h';
    setFovAxisButton('a');
    focalLength.mm = Math.round(filmFrameFor(fov.axis) / (2 * Math.tan(fov.rad / 2)));
    ['x', 'y', 'z'].forEach((axis) => {
      rotation[axis].deg = 0;
      rotation[axis].rad = 0;
    });
    showValues();
    element('#fLength').value = focalLength.mm + focalLength.unit;
    sendVars();
  }

  function fetchFromPath() {
    fov.axis = fovAxisFromButton();
    evalHost("Gridz.setFovAxis('" + fov.axis + "')");
    host().addEventListener('varArray', displayVarArray);
    evalHost('Gridz.fetchFromPath()');
  }

  function generateGridCheckHandler(event) {
    host().removeEventListener('gridExists', generateGridCheckHandler);
    if (isTrue(event.data)) {
      whenGrid();
    }
  }

  function generate() {
    syncVars();
    evalHost('Gridz.construct()', () => {
      debug('Gridz pathItem created');
      host().addEventListener('gridExists', generateGridCheckHandler);
      evalHost('Gridz.gridCheck()');
    });
  }

  function del() {
    if (!confirm('Deleting Gridz pathItem will reset all values to their default')) {
      return;
    }

    evalHost('Gridz.deleteGrid()');
    whenNoGrid();
    initGridz();
  }

  function delVPs() {
    evalHost('Gridz.deleteVPs()');
    showFilledMatchSlots();
  }

  // One redraw in flight at a time: requests made meanwhile are coalesced
  // into one, sent with the latest panel values when the host answers. A
  // full redraw is never replaced by a draft.
  function redraw(hostCall) {
    if (isRedrawing) {
      if (pendingRedraw !== FULL_REDRAW) {
        pendingRedraw = hostCall;
      }
      return;
    }

    isRedrawing = true;
    syncVars();
    evalHost(hostCall, () => {
      const next = pendingRedraw;
      isRedrawing = false;
      pendingRedraw = null;
      if (next) {
        redraw(next);
      }
    });
    element('#visibility').classList.remove('active');
  }

  function update() {
    redraw(FULL_REDRAW);
  }

  // While a value is scrubbed: a coarse grid that follows the drag.
  function draft() {
    redraw(DRAFT_REDRAW);
  }

  function print() {
    if (state.isInGrabMode) {
      return;
    }

    element('.visibility').classList.add('active');
    evalHost('Gridz.printGrid()');
  }

  // Each slot ticked once its path is usable. Match with guides, or with
  // one slot, left and right, or all three.
  function showFilledMatchSlots() {
    evalHost('Gridz.filledMatchSlots()', (result) => {
      const filled = result === 'EvalScript error.' ? [] : String(result).split(',');
      const sides = MATCH_IDS.filter((id) => filled.indexOf(matchSide(id)) !== -1);
      const isTopFilled = filled.indexOf('tVP') !== -1;
      MATCH_IDS.forEach((id) => {
        element('#' + id).classList.toggle('filled', sides.indexOf(id) !== -1);
      });
      element('#match').disabled = filled.indexOf('guides') === -1 && !(sides.length === 1 ||
        sides.length === 3 || (sides.length === 2 && !isTopFilled));
    });
  }

  function showMatchStatus(text) {
    element('#matchStatus').textContent = text;
  }

  // 3 -> 2 -> 1 -> 3 vanishing points, for the next Guides.
  function cycleMatchCount() {
    matchCount = matchCount === 1 ? 3 : matchCount - 1;
    element('#vpCountLabel').textContent = matchCount + ' VP';
    MATCH_IDS.forEach((id) => {
      element('#' + id).classList.toggle('unused', SLOTS_BY_COUNT[matchCount].indexOf(id) === -1);
    });
  }

  // The guides for the chosen count, shown (new ones from the grid when
  // there are none for it), the grid hidden behind them.
  function showGuides() {
    deactivateMatchButtons();
    element('#visibility').classList.add('active');
    state.isPerspectiveMatchClicked = true;
    evalHost('Gridz.showGuides(' + matchCount + ')', () => {
      showMatchStatus(GUIDES_HINT[matchCount]);
      showFilledMatchSlots();
    });
  }

  // One preview at a time: the host answers '' (nothing moved), an error
  // for the status line, or the camera values.
  function pollGuides() {
    if (isPreviewing) {
      return;
    }

    isPreviewing = true;
    evalHost('Gridz.matchPreview()', (result) => {
      const text = String(result);
      isPreviewing = false;
      if (!text || text === 'EvalScript error.') {
        return;
      }
      if (text.indexOf('error:') === 0) {
        showMatchStatus(text.slice('error:'.length));
        return;
      }
      if (text.indexOf('stopped:') === 0) {
        stopLive();
        showMatchStatus(text.slice('stopped:'.length));
        return;
      }

      showMatchStatus('');
      displayCamera(text);
    });
  }

  // isForMatch: Match follows, and folds the history since Live started
  // (the host forgets that start itself).
  function stopLive(isForMatch) {
    element('#live').classList.remove('active');
    if (livePoll !== null) {
      clearInterval(livePoll);
      livePoll = null;
      if (isForMatch !== true) {
        evalHost('Gridz.liveStop()');
      }
    }
  }

  // Live on: the guides shown and polled; each move re-solves the grid, and
  // Match folds the previews and guide drags into one history step.
  function toggleLive() {
    if (!element('#live').classList.contains('active')) {
      stopLive();
      return;
    }

    showGuides();
    evalHost('Gridz.liveStart()');
    if (livePoll === null) {
      livePoll = setInterval(pollGuides, LIVE_POLL_MS);
    }
  }

  // 'LVP' -> 'lVP', the host's name for the side.
  function matchSide(id) {
    return id.charAt(0).toLowerCase() + id.slice(1);
  }

  function vpMatch() {
    const active = MATCH_IDS.find((id) => element('#' + id) &&
      element('#' + id).classList.contains('active'));
    showFilledMatchSlots();
    if (!active) {
      evalHost('Gridz.deselectMatchPaths()');
      return;
    }

    evalHost("Gridz.selectMatchPath('" + matchSide(active) + "')");
  }

  function deactivateMatchButtons() {
    document.querySelectorAll('.vpMatch').forEach((item) => item.classList.remove('active'));
  }

  function perspMatch() {
    stopLive(true);
    showMatchStatus('');
    syncVars();
    deactivateMatchButtons();
    host().addEventListener('varArray', displayVarArray);
    evalHost('Gridz.perspectiveMatch()');
    evalHost('Gridz.restoreTool()');
    evalHost('Gridz.forgetTool()');
    whenGrid();
    showFilledMatchSlots();
  }

  // item: one of the clear buttons, #LVPclear, #RVPclear or #TVPclear.
  function clearVPMatch(item) {
    const id = MATCH_IDS.find((candidate) => item.id === candidate + 'clear');
    if (!id) {
      return;
    }

    evalHost("Gridz.clearMatchPath('" + matchSide(id) + "')");
    deactivateMatchButtons();
    element('#' + id).classList.add('active');
    showFilledMatchSlots();
  }

  function getCookie(name) {
    const prefix = name + '=';
    const cookie = decodeURIComponent(document.cookie).split(';')
      .map((part) => part.replace(LEADING_SPACES, ''))
      .find((part) => part.indexOf(prefix) === 0);

    return cookie ? cookie.substring(prefix.length) : '';
  }

  function setCookie(key, value) {
    document.cookie = documentId + '[' + key + ']=' + value;
  }

  function saveCookies() {
    const axisClass = Object.keys(FOV_AXIS_BY_CLASS)
      .find((className) => element('#fovAxis').classList.contains(className));
    LOCK_NAMES.forEach((lockName) => {
      setCookie(lockName, element('#' + lockName).classList.contains('active'));
    });
    if (axisClass) {
      setCookie('fovAxis', axisClass);
    }
    setCookie('visibility', !element('#visibility').classList.contains('active'));
    debug('document ' + documentId + ' panel state saved in document.cookie');
  }

  function matchLockStateToCookie(lockName) {
    const lock = element('#' + lockName);
    const isLocked = getCookie(documentId + '[' + lockName + ']') === 'true';
    lock.classList.toggle('active', isLocked);
    lock.getAttribute('target').split(' ').forEach((targetId) => {
      const target = document.getElementById(targetId);
      target.disabled = isLocked;
      target.classList.toggle('disabled', isLocked);
    });
  }

  function loadCookies(event) {
    if (event) {
      host().removeEventListener('docId', loadCookies);
      documentId = event.data;
    }

    const axisClass = getCookie(documentId + '[fovAxis]');
    const visibility = getCookie(documentId + '[visibility]');
    LOCK_NAMES.forEach(matchLockStateToCookie);
    if (FOV_AXIS_BY_CLASS[axisClass]) {
      setFovAxisButton(axisClass);
    }
    if (visibility === 'true' || visibility === 'false') {
      element('#visibility').classList.toggle('active', visibility === 'false');
    }
    document.dispatchEvent(new CustomEvent('cookiesLoaded'));
  }

  function showGrabState(name) {
    element('#grabLabel').textContent = GRAB_STATES[name].label;
    element('#grabTip').textContent = GRAB_STATES[name].tip;
  }

  // First click: every input locked, the four handles drawn as a pen path.
  function enterGrabMode() {
    stopLive();
    saveCookies();
    showGrabState('grabbing');
    document.querySelectorAll('input').forEach((item) => {
      item.disabled = true;
      item.classList.add('disabled');
    });
    document.querySelectorAll('.lock').forEach((item) => {
      item.classList.add('active');
      item.disabled = true;
    });
    ['#fovAxis', '#visibility', '#print', '#delete', '#perspMatchBtn'].forEach((selector) => {
      element(selector).disabled = true;
    });
    evalHost('Gridz.storeTool()');
    evalHost('Gridz.grabInit()');
    element('#visibility').classList.add('active');
  }

  // Second click: the host reads the moved handle and redraws the grid.
  function finishGrab() {
    syncVars();
    evalHost('Gridz.restoreTool()');
    host().addEventListener('varArray', displayVarArray);
    host().addEventListener('grabExit', exitGrabMode);
    evalHost('Gridz.grab()');
  }

  function grab() {
    state.isInGrabMode = true;
    if (element('#grabBtn').classList.contains('active')) {
      enterGrabMode();
      return;
    }

    finishGrab();
  }

  // isDone false: two handles moved, the user tries again.
  function exitGrabMode(event) {
    const isDone = isTrue(event.data);
    state.isInGrabMode = false;
    host().removeEventListener('grabExit', exitGrabMode);
    if (!isDone) {
      element('#grabBtn').classList.add('active');
      showGrabState('retry');
      return;
    }

    element('#grabBtn').classList.remove('active');
    showGrabState('idle');
    loadCookies();
    document.querySelectorAll('button').forEach((item) => {
      item.disabled = false;
    });
    showFilledMatchSlots();
    evalHost('Gridz.revealGrid()');
  }

  function distantGrab() {
    element('#grabBtn').classList.toggle('active');
    grab();
  }

  return {
    debug,
    initDebugMode,
    initPersistent,
    initGridz,
    initFrameEvents,
    saveCookies,
    fovToF,
    fToFov,
    fovAxisHandler,
    syncVars,
    generate,
    update,
    draft,
    perspMatch,
    cycleMatchCount,
    showGuides,
    toggleLive,
    stopLive,
    vpMatch,
    showFilledMatchSlots,
    clearVPMatch,
    grab,
    distantGrab,
    hideRevealGrid,
    distantHideRevealGrid,
    del,
    delVPs,
    print,
  };
}());
