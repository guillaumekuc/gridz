// Curved grids in Krita (docs/05), over the CEP facade, which only draws
// straight ones (CEP stays 2.0). The facade keeps working on the straight
// grid of the same focal distance R (Curvature 0 %, the camera UXP's
// Persp. Match uses); this layer, built after it into host.js, translates
// at the three places a camera crosses:
// - in: receiveVars takes the panel's curvature and turns its field of view
//   (up to 359°) into the straight one with the same R;
// - out: each varArray, and the camera reframe returns, turn back to the
//   curved field of view, the curvature appended (as UXP sends it; none for
//   a straight grid);
// - the grid path: drawn as the curved handles, a lens and Bézier curves
//   (core/curves.js) from the camera the facade drew the straight one with;
//   read back as the straight handles at R. Grab's path the same way.
// The lens: two one-node sub paths after the handles, at the center of
// vision, their handles R long (up) and k·R long (right): crop, resize and
// rotation in Krita move and scale them with the grid, the ratio keeps k.
// Persp. Match solves straight lines and its grid comes out straight.
/* global Gridz */
(function (api) {
  var geometry = Gridz.geometry;
  var curves = Gridz.curves;
  var krita = Gridz.krita;
  var PATH_NAMES = krita.PATH_NAMES;
  var HANDLE_COUNT = 4;
  var LENS_INDEX = HANDLE_COUNT;
  var PERCENT = 100;
  var EQUAL_PX = 1e-6;
  var state = {
    curveK: 1,
    // The camera and canvas unit the facade last took the handles from,
    // and the canvas and ray count it last traced rays with.
    handlesFrom: null,
    rays: null,
    // R of the lens last read back, until new values come: the field of
    // view the facade then sends is the lens's (its handles are rounded to
    // the pixel, which moves R at wide angles), as UXP reads it.
    readRadius: null,
    isMatching: false
  };
  var adapter = {
    drawPath: krita.drawPath,
    readHandles: krita.readHandles,
    dispatch: krita.dispatch
  };
  var facade = {
    receiveVars: api.receiveVars,
    perspectiveMatch: api.perspectiveMatch,
    reframe: api.reframe
  };

  function isCurved() {
    return !curves.isStraight(state.curveK);
  }

  function setCurvaturePercent(percent) {
    var value = Number(percent);
    if (!isFinite(value)) {
      return;
    }

    state.curveK = 1 - Math.max(0, Math.min(PERCENT, value)) / PERCENT;
  }

  function curvaturePercent() {
    return Math.round((1 - state.curveK) * PERCENT);
  }

  // The facade draws its handles from geometry.vanishingPoints and its rays
  // through rays.forPoint(...).segments: both noted on the way, so the
  // curved grid is drawn from the exact camera, canvas and ray count.
  (function noteFacadeDrawing() {
    var vanishingPoints = geometry.vanishingPoints;
    var forPoint = Gridz.rays.forPoint;
    geometry.vanishingPoints = function (camera, canvasUnit) {
      state.handlesFrom = { camera: camera, canvasUnit: canvasUnit };

      return vanishingPoints(camera, canvasUnit);
    };
    Gridz.rays.forPoint = function (point, isInfinite, angle) {
      var strategy = forPoint(point, isInfinite, angle);
      var segments = strategy.segments;
      strategy.segments = function (canvas, rayCount) {
        state.rays = { canvas: canvas, rayCount: rayCount };

        return segments(canvas, rayCount);
      };

      return strategy;
    };
  }());

  function lensLists(centerOfVision, radius, curveK) {
    var centerX = centerOfVision.x;
    var centerY = centerOfVision.y;

    return [[[centerX, centerY, centerX, centerY - radius]], [[centerX, centerY, centerX + curveK * radius, centerY]]];
  }

  function handleLength(point) {
    return point ? Math.sqrt(Math.pow(point[2] - point[0], 2) + Math.pow(point[3] - point[1], 2)) : 0;
  }

  // { k, radius } of a grid path's lens, or null: a straight grid.
  function readLens(lists) {
    var radiusPoint = lists && lists[LENS_INDEX] && lists[LENS_INDEX].length === 1 ? lists[LENS_INDEX][0] : null;
    var curvePoint = radiusPoint && lists[LENS_INDEX + 1] && lists[LENS_INDEX + 1].length === 1 ?
      lists[LENS_INDEX + 1][0] : null;
    var radius = handleLength(radiusPoint);
    if (curvePoint === null || !(radius > EQUAL_PX)) {
      return null;
    }

    return { k: Math.min(1, handleLength(curvePoint) / radius), radius: radius };
  }

  function lensAt(centerOfVision, lens) {
    return { k: lens.k, radius: lens.radius, centerOfVision: centerOfVision, rotationZ: 0 };
  }

  function unreadable() {
    var nowhere = { x: NaN, y: NaN };

    return { centerOfVision: nowhere, left: nowhere, top: nowhere, right: nowhere };
  }

  // Curved handles back to the straight ones of the same directions at R.
  function straightHandles(handles, lens) {
    return curves.straightHandles(handles, lensAt(handles.centerOfVision, lens), lens.radius) || unreadable();
  }

  // A straight handle at R to where its direction lands on the curved grid.
  function curvedHandle(point, centerOfVision, lens) {
    var direction = geometry.isFinitePoint(point) ?
      { x: point.x - centerOfVision.x, y: point.y - centerOfVision.y, z: lens.radius } :
      { x: point.direction.x, y: point.direction.y, z: 0 };
    var length = Math.sqrt(direction.x * direction.x + direction.y * direction.y + direction.z * direction.z);
    var unitDirection = { x: direction.x / length, y: direction.y / length, z: direction.z / length };

    return curves.project(unitDirection, lensAt(centerOfVision, lens)) ||
      geometry.pointAtInfinity(geometry.unitVector({ x: unitDirection.x, y: unitDirection.y }), centerOfVision);
  }

  function isSamePoint(first, second) {
    var coordinate;
    for (coordinate = 0; coordinate < first.length; coordinate++) {
      if (!(Math.abs(first[coordinate] - second[coordinate]) <= EQUAL_PX)) {
        return false;
      }
    }

    return true;
  }

  function isSameHandles(lists, points) {
    var drawn = krita.handleLists(points);
    var index;
    for (index = 0; index < HANDLE_COUNT; index++) {
      if (!lists[index] || !isSamePoint(drawn[index][0], lists[index][0])) {
        return false;
      }
    }

    return true;
  }

  // The curved grid of the straight one the facade drew (pointLists: its
  // four handles, then its rays when it had a canvas).
  function curvedGridLists(pointLists) {
    var from = state.handlesFrom;
    var straight = from && geometry.vanishingPoints(from.camera, from.canvasUnit);
    var radius;
    var camera;
    var lists;
    if (!straight || !isSameHandles(pointLists, straight)) {
      return pointLists;
    }

    radius = straight.radius;
    camera = {
      centerOfVision: from.camera.centerOfVision,
      fovRadians: curves.fovFor(radius, from.canvasUnit, state.curveK),
      rotation: from.camera.rotation
    };
    lists = krita.handleLists(curves.vanishingPoints(camera, from.canvasUnit, state.curveK))
      .concat(lensLists(camera.centerOfVision, radius, state.curveK));
    if (pointLists.length > HANDLE_COUNT && state.rays) {
      lists = lists.concat(curves.curveLists(camera, from.canvasUnit, state.curveK,
        state.rays.canvas, state.rays.rayCount));
    }

    return lists;
  }

  function gridLens() {
    return readLens(krita.readPoints(PATH_NAMES.grid));
  }

  function drawPath(name, pointLists) {
    var lens;
    if (name === PATH_NAMES.grid && state.isMatching) {
      state.curveK = 1;
    }
    if (name === PATH_NAMES.grid && isCurved()) {
      adapter.drawPath(name, curvedGridLists(pointLists));
      return;
    }
    if (name === PATH_NAMES.grab && gridLens() !== null) {
      adapter.drawPath(name, curvedGrabLists(pointLists));
      return;
    }

    adapter.drawPath(name, pointLists);
  }

  // Grab starts from the grid's handles: then its own nodes, so an unmoved
  // grab reads back exactly as it started; otherwise each one projected.
  function curvedGrabLists(pointLists) {
    var gridLists = krita.readPoints(PATH_NAMES.grid);
    var lens = readLens(gridLists);
    var gridHandles = gridLists.slice(0, HANDLE_COUNT);
    var straight = straightHandles(readHandleLists(gridHandles), lens);
    if (isSameHandles(pointLists, straight)) {
      return gridHandles;
    }

    return krita.handleLists(curvedHandlesOf(pointLists, lens));
  }

  function readHandleLists(lists) {
    return {
      centerOfVision: krita.readHandle(lists[0][0]),
      left: krita.readHandle(lists[1][0]),
      top: krita.readHandle(lists[2][0]),
      right: krita.readHandle(lists[3][0])
    };
  }

  function curvedHandlesOf(pointLists, lens) {
    var center = krita.readHandle(pointLists[0][0]);

    return {
      centerOfVision: center,
      left: curvedHandle(krita.readHandle(pointLists[1][0]), center, lens),
      top: curvedHandle(krita.readHandle(pointLists[2][0]), center, lens),
      right: curvedHandle(krita.readHandle(pointLists[3][0]), center, lens)
    };
  }

  // The grid path is the truth for the curvature: read back, a lens sets it,
  // none makes it straight. Grab's handles are read against the grid's lens.
  function readHandles(name) {
    var handles = adapter.readHandles(name);
    var lens;
    if (name === PATH_NAMES.grid) {
      lens = readLens(krita.readPoints(name));
      state.curveK = lens === null ? 1 : lens.k;
      state.readRadius = lens === null ? null : lens.radius;

      return lens === null ? handles : straightHandles(handles, lens);
    }
    lens = name === PATH_NAMES.grab ? gridLens() : null;

    return lens === null ? handles : straightHandles(handles, lens);
  }

  // [cvx, cvy, fov, rx, ry, rz, axis, height, width]: the straight field of
  // view back to the curved one, the curvature appended.
  function curvedValues(values) {
    var unit;
    var radius;
    var curved;
    if (!isCurved() || !values || values.length < 9) {
      return values;
    }

    unit = geometry.canvasUnitFor({ width: Number(values[8]), height: Number(values[7]) }, values[6]);
    radius = state.readRadius || geometry.radiusFor(geometry.toRadians(Number(values[2])), unit);
    curved = values.slice(0, 9);
    curved[2] = geometry.toDegrees(curves.fovFor(radius, unit, state.curveK));

    return curved.concat(curvaturePercent());
  }

  function dispatch(type, data) {
    if (type === 'varArray' && state.isMatching) {
      state.curveK = 1;
    }

    adapter.dispatch(type, type === 'varArray' ? curvedValues(data) : data);
  }

  // The panel's values, with vars.curvature (0-100 %, none: unchanged) and
  // a field of view that can pass 180° when curved.
  function receiveVars(vars) {
    var unit;
    var straightFov;
    var copy = {};
    var key;
    state.readRadius = null;
    if (vars.curvature !== undefined) {
      setCurvaturePercent(vars.curvature);
    }
    for (key in vars) {
      if (Object.prototype.hasOwnProperty.call(vars, key)) {
        copy[key] = vars[key];
      }
    }
    unit = geometry.canvasUnitFor(krita.canvasSize(), vars.fovAxis);
    if (isCurved() && unit > 0 && vars.fovRad > 0) {
      straightFov = curves.fovFor(curves.radiusFor(vars.fovRad, unit, state.curveK), unit, 1);
      copy.fovRad = straightFov;
      copy.fovDeg = geometry.toDegrees(straightFov);
    }

    facade.receiveVars(copy);
  }

  // A matched grid comes out straight: the camera it sends and the grid it
  // draws (only once solved) set Curvature 0 %.
  function perspectiveMatch(centerMode) {
    state.isMatching = true;
    try {
      return facade.perspectiveMatch(centerMode);
    } finally {
      state.isMatching = false;
    }
  }

  // The camera after a frame change, as text for the panel.
  function reframe(kind, angleDegrees) {
    var answer = facade.reframe(kind, angleDegrees);

    return answer ? curvedValues(String(answer).split(',')).join(',') : answer;
  }

  krita.drawPath = drawPath;
  krita.readHandles = readHandles;
  krita.dispatch = dispatch;
  api.receiveVars = receiveVars;
  api.perspectiveMatch = perspectiveMatch;
  api.reframe = reframe;
  api.setCurvature = setCurvaturePercent;
}(Gridz));
