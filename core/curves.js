// Curvilinear grids (docs/05-curvilinear-perspective.md): the same camera as
// the straight grid, the view sphere flattened with r = R·g_k(θ) instead of
// R·tan θ. k = 1 is the straight grid (drawn by rays.js, not here), ½
// stereographic, 0 equidistant fisheye. Each grid line is a half great
// circle, sampled, cut where it leaves the sphere or the canvas, then fitted
// with cubic Béziers so a path stays light. No Photoshop calls, ES3 only.
/* exported Gridz */
var Gridz = Gridz || /** @type {typeof Gridz} */ ({});

Gridz.curves = (function () {
  var geometry = Gridz.geometry;
  var HALF_TURN = Math.PI;
  var QUARTER_TURN = Math.PI / 2;
  // Below this k is the equidistant fisheye (tan(kθ)/k → θ).
  var EQUIDISTANT_K = 1e-6;
  // Above this k the grid is straight: rays.js draws it.
  var STRAIGHT_K = 0.9995;
  // Samples per half great circle (1.875° each), and per coverage test.
  var LINE_SAMPLES = 96;
  var COVERAGE_SAMPLES = 32;
  // Plane angles tried around an axis to find the ones crossing the canvas.
  var COVERAGE_STEPS = 180;
  // Directions this close to the sphere's edge are left out (g blows up).
  var EDGE_MARGIN = 1e-3;
  // A chord longer than this (in R) is halved until it is shorter: near the
  // rim a curve sweeps fast. One still this long after JUMP_DEPTH halvings is
  // a curve wrapping round the rim behind the eye (k < ½): cut there.
  var WRAP_JUMP = 0.3;
  var JUMP_DEPTH = 12;
  // Points farther than this many canvas diagonals from f are dropped.
  var FAR_LIMIT = 20;
  // A Bézier may stray this far (px) from the samples it replaces, and
  // spans at most this many samples (30° of arc).
  var FIT_TOLERANCE = 0.35;
  var FIT_SPAN = 16;

  /**
   * @param {number} curveK
   * @returns {boolean}
   */
  function isStraight(curveK) {
    return !(curveK < STRAIGHT_K);
  }

  // g_k(θ) in units of R.
  function radial(curveK, theta) {
    if (curveK < EQUIDISTANT_K) {
      return theta;
    }

    return Math.tan(curveK * theta) / curveK;
  }

  function radialInverse(curveK, distance) {
    if (curveK < EQUIDISTANT_K) {
      return distance;
    }

    return Math.atan(curveK * distance) / curveK;
  }

  // Where g blows up (90°/k) or the sphere ends (180°).
  function maxTheta(curveK) {
    if (curveK < EQUIDISTANT_K) {
      return HALF_TURN;
    }

    return Math.min(HALF_TURN, QUARTER_TURN / curveK);
  }

  function maxFovRadians(curveK) {
    return 2 * maxTheta(curveK);
  }

  // R so that θ = FoV/2 lands on the canvas edge; k = 1 gives geometry.radiusFor.
  /**
   * @param {number} fovRadians
   * @param {number} canvasUnit
   * @param {number} curveK
   * @returns {number}
   */
  function radiusFor(fovRadians, canvasUnit, curveK) {
    var halfFov = Math.min(fovRadians / 2, maxTheta(curveK) * (1 - EDGE_MARGIN));

    return canvasUnit / radial(curveK, halfFov);
  }

  // The field of view whose R is `radius`, the inverse of radiusFor.
  /**
   * @param {number} radius
   * @param {number} canvasUnit
   * @param {number} curveK
   * @returns {number}
   */
  function fovFor(radius, canvasUnit, curveK) {
    return 2 * radialInverse(curveK, canvasUnit / radius);
  }

  function turned(vector, angle) {
    var cosine = Math.cos(angle);
    var sine = Math.sin(angle);

    return {
      x: cosine * vector.x - sine * vector.y,
      y: sine * vector.x + cosine * vector.y
    };
  }

  // lens: { k, radius, centerOfVision, rotationZ }. A unit direction in the
  // camera frame (before rz) to its page point, or null where g is undefined.
  /**
   * @param {Vector3} direction
   * @param {Lens} lens
   * @returns {CurvePoint | null}
   */
  function project(direction, lens) {
    var theta = Math.acos(Math.max(-1, Math.min(1, direction.z)));
    var across = Math.sqrt(direction.x * direction.x + direction.y * direction.y);
    var distance;
    var onScreen;
    if (theta >= maxTheta(lens.k) - EDGE_MARGIN) {
      return null;
    }
    if (across < 1e-12) {
      return { x: lens.centerOfVision.x, y: lens.centerOfVision.y };
    }

    distance = lens.radius * radial(lens.k, theta);
    onScreen = turned({ x: distance * direction.x / across, y: distance * direction.y / across },
      lens.rotationZ);

    return { x: lens.centerOfVision.x + onScreen.x, y: lens.centerOfVision.y + onScreen.y };
  }

  // A page point back to its unit direction in the page frame (rz kept):
  // the azimuth stays, the distance from f gives θ.
  function unproject(point, lens) {
    var offsetX = point.x - lens.centerOfVision.x;
    var offsetY = point.y - lens.centerOfVision.y;
    var distance = Math.sqrt(offsetX * offsetX + offsetY * offsetY);
    var theta = radialInverse(lens.k, distance / lens.radius);
    var sine = Math.sin(theta);
    if (distance < 1e-9) {
      return { x: 0, y: 0, z: 1 };
    }

    return { x: sine * offsetX / distance, y: sine * offsetY / distance, z: Math.cos(theta) };
  }

  function unit3(vector) {
    var length = Math.sqrt(vector.x * vector.x + vector.y * vector.y + vector.z * vector.z);

    return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
  }

  function cross(first, second) {
    return {
      x: first.y * second.z - first.z * second.y,
      y: first.z * second.x - first.x * second.z,
      z: first.x * second.y - first.y * second.x
    };
  }

  function blend(first, firstWeight, second, secondWeight) {
    return {
      x: firstWeight * first.x + secondWeight * second.x,
      y: firstWeight * first.y + secondWeight * second.y,
      z: firstWeight * first.z + secondWeight * second.z
    };
  }

  // The lens a camera draws with: camera as geometry.vanishingPoints takes it.
  /**
   * @param {Camera} camera
   * @param {number} canvasUnit
   * @param {number} curveK
   * @returns {Lens}
   */
  function lensFor(camera, canvasUnit, curveK) {
    return {
      k: curveK,
      radius: radiusFor(camera.fovRadians, canvasUnit, curveK),
      centerOfVision: camera.centerOfVision,
      rotationZ: camera.rotation.z
    };
  }

  // Not on the page (behind the sphere's edge): a direction, like a straight
  // grid's point at infinity, along the axis's azimuth.
  function vanishingPoint(axis, lens) {
    var point = project(unit3(axis), lens);
    if (point !== null) {
      return { x: Math.round(point.x), y: Math.round(point.y) };
    }

    return geometry.pointAtInfinity(
      geometry.unitVector(turned({ x: axis.x, y: axis.y }, lens.rotationZ)),
      lens.centerOfVision
    );
  }

  // The four handles of a curved grid: the VPs where the axes land with g.
  /**
   * @param {Camera} camera
   * @param {number} canvasUnit
   * @param {number} curveK
   * @returns {VanishingPoints}
   */
  function vanishingPoints(camera, canvasUnit, curveK) {
    var lens = lensFor(camera, canvasUnit, curveK);
    var axes = geometry.axisDirections(camera.rotation);

    return {
      radius: lens.radius,
      centerOfVision: { x: lens.centerOfVision.x, y: lens.centerOfVision.y },
      left: vanishingPoint(axes.left, lens),
      top: vanishingPoint(axes.top, lens),
      right: vanishingPoint(axes.right, lens)
    };
  }

  // Two unit vectors square to the axis and to each other: the pencil of
  // planes around the axis is spanned by them.
  function pencilBasis(axis) {
    var reference = Math.abs(axis.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    var first = unit3(cross(axis, reference));

    return { axis: axis, first: first, second: cross(axis, first) };
  }

  // The half great circle of the plane at `angle` around the axis, from the
  // VP (t = 0) to the anti-VP (t = π).
  function circleAt(basis, angle) {
    var normal = blend(basis.first, Math.cos(angle), basis.second, Math.sin(angle));

    return { axis: basis.axis, across: cross(normal, basis.axis) };
  }

  function circlePoint(circle, parameter) {
    return blend(circle.axis, Math.cos(parameter), circle.across, Math.sin(parameter));
  }

  function isFar(point, lens, farDistance) {
    var offsetX = point.x - lens.centerOfVision.x;
    var offsetY = point.y - lens.centerOfVision.y;

    return offsetX * offsetX + offsetY * offsetY > farDistance * farDistance;
  }

  function isJump(point, last, lens) {
    var jumpX = point.x - last.x;
    var jumpY = point.y - last.y;
    var limit = WRAP_JUMP * lens.radius;

    return jumpX * jumpX + jumpY * jumpY > limit * limit;
  }

  function closeRun(runs, run) {
    if (run.length > 1) {
      runs.push(run);
    }
  }

  // The page point at `parameter` on the circle, carrying it as t; null off
  // the sphere or too far.
  function sampleAt(trace, parameter) {
    var point = project(circlePoint(trace.circle, parameter), trace.lens);
    if (point === null || isFar(point, trace.lens, trace.farDistance)) {
      return null;
    }
    point.t = parameter;

    return point;
  }

  function cutRun(trace) {
    closeRun(trace.runs, trace.run);
    trace.run = [];
  }

  // Adds `point` after the run's last point, with the points between them a
  // chord too long needs (see WRAP_JUMP). A long chord with both ends past
  // the canvas's farthest corner is cut, not halved: it never shows.
  function extend(trace, point, depth) {
    var last = trace.run.length > 0 ? trace.run[trace.run.length - 1] : null;
    var middle;
    if (last !== null && isJump(point, last, trace.lens)) {
      middle = depth > 0 && !(isFar(last, trace.lens, trace.reach) && isFar(point, trace.lens, trace.reach)) ?
        sampleAt(trace, (last.t + point.t) / 2) : null;
      if (middle === null) {
        cutRun(trace);
      } else {
        extend(trace, middle, depth - 1);
        extend(trace, point, depth - 1);
        return;
      }
    }
    if (last !== null && trace.canvas && boxesOverlap(last, point, trace.canvas)) {
      trace.crosses = true;
    }
    trace.run.push(point);
  }

  // The circle sampled at `count` steps, both ends (VP and anti-VP)
  // included, as runs of page points where it is defined and continuous.
  function sampledRuns(circle, lens, count, farDistance, reach) {
    var trace = { circle: circle, lens: lens, farDistance: farDistance, reach: reach, runs: [], run: [] };
    var sampleIndex;
    var point;
    for (sampleIndex = 0; sampleIndex <= count; sampleIndex++) {
      point = sampleAt(trace, HALF_TURN * sampleIndex / count);
      if (point === null) {
        cutRun(trace);
        continue;
      }
      extend(trace, point, JUMP_DEPTH);
    }
    cutRun(trace);

    return trace.runs;
  }

  function boxesOverlap(first, second, canvas) {
    return Math.max(first.x, second.x) >= 0 && Math.min(first.x, second.x) <= canvas.width &&
      Math.max(first.y, second.y) >= 0 && Math.min(first.y, second.y) <= canvas.height;
  }

  // Index i is kept when one of its two chords may touch the canvas.
  function touchesCanvas(run, index, canvas) {
    var hasBefore = index > 0 && boxesOverlap(run[index - 1], run[index], canvas);
    var hasAfter = index < run.length - 1 && boxesOverlap(run[index], run[index + 1], canvas);

    return hasBefore || hasAfter;
  }

  // The parts of a run that cross the canvas.
  function onCanvas(run, canvas) {
    var parts = [];
    var part = [];
    var index;
    for (index = 0; index < run.length; index++) {
      if (touchesCanvas(run, index, canvas)) {
        part.push(run[index]);
        continue;
      }
      closeRun(parts, part);
      part = [];
    }
    closeRun(parts, part);

    return parts;
  }

  // The distance from f to the canvas's farthest corner.
  function reachFor(lens, canvas) {
    var acrossX = Math.max(lens.centerOfVision.x, canvas.width - lens.centerOfVision.x);
    var acrossY = Math.max(lens.centerOfVision.y, canvas.height - lens.centerOfVision.y);

    return Math.sqrt(acrossX * acrossX + acrossY * acrossY);
  }

  function farDistanceFor(canvas) {
    return FAR_LIMIT * Math.sqrt(canvas.width * canvas.width + canvas.height * canvas.height);
  }

  // Early out at the first chord that may touch the canvas: called for
  // every plane angle tried, it is the costly part of a redraw.
  function crossesCanvas(circle, lens, canvas, count) {
    var trace = {
      circle: circle, lens: lens, farDistance: farDistanceFor(canvas), reach: reachFor(lens, canvas),
      runs: [], run: [],
      canvas: canvas, crosses: false
    };
    var sampleIndex;
    var point;
    for (sampleIndex = 1; sampleIndex < count && !trace.crosses; sampleIndex++) {
      point = sampleAt(trace, HALF_TURN * sampleIndex / count);
      if (point === null) {
        cutRun(trace);
        continue;
      }
      extend(trace, point, JUMP_DEPTH);
    }

    return trace.crosses;
  }

  // The plane angles (of COVERAGE_STEPS around the axis) whose circle
  // crosses the canvas.
  function coveredSteps(basis, lens, canvas) {
    var covered = [];
    var stepIndex;
    for (stepIndex = 0; stepIndex < COVERAGE_STEPS; stepIndex++) {
      if (crossesCanvas(circleAt(basis, 2 * HALF_TURN * stepIndex / COVERAGE_STEPS), lens,
        canvas, COVERAGE_SAMPLES)) {
        covered.push(stepIndex);
      }
    }

    return covered;
  }

  // Like rays.js's fans: every way round (rayCount half circles, rayCount/2
  // whole lines) when the VP sees the whole canvas, else rayCount/2 + 1
  // lines spread over the angles that reach it.
  function planeAngles(basis, lens, canvas, rayCount) {
    var covered = coveredSteps(basis, lens, canvas);
    var stepAngle = 2 * HALF_TURN / COVERAGE_STEPS;
    var count = covered.length === COVERAGE_STEPS ? rayCount : rayCount / 2 + 1;
    var angles = [];
    var planeIndex;
    var position;
    if (covered.length === 0) {
      return angles;
    }

    for (planeIndex = 0; planeIndex < count; planeIndex++) {
      position = (planeIndex + 0.5) * covered.length / count;
      angles.push((covered[Math.floor(position)] + position - Math.floor(position) - 0.5) * stepAngle);
    }

    return angles;
  }

  // Tangent at a sample, per unit of the circle's parameter t (samples are
  // denser near the rim): central difference inside, one sided at the ends.
  function tangentAt(part, index) {
    var before = part[Math.max(0, index - 1)];
    var after = part[Math.min(part.length - 1, index + 1)];
    var span = after.t - before.t;

    return { x: (after.x - before.x) / span, y: (after.y - before.y) / span };
  }

  // The Hermite cubic from sample `fromIndex` to sample `toIndex`, as Bézier controls.
  function hermite(part, fromIndex, toIndex) {
    var third = (part[toIndex].t - part[fromIndex].t) / 3;
    var startTangent = tangentAt(part, fromIndex);
    var endTangent = tangentAt(part, toIndex);

    return {
      start: part[fromIndex],
      startControl: { x: part[fromIndex].x + third * startTangent.x, y: part[fromIndex].y + third * startTangent.y },
      endControl: { x: part[toIndex].x - third * endTangent.x, y: part[toIndex].y - third * endTangent.y },
      end: part[toIndex]
    };
  }

  function bezierPoint(cubic, parameter) {
    var rest = 1 - parameter;
    var weights = [rest * rest * rest, 3 * rest * rest * parameter, 3 * rest * parameter * parameter,
      parameter * parameter * parameter];

    return {
      x: weights[0] * cubic.start.x + weights[1] * cubic.startControl.x +
        weights[2] * cubic.endControl.x + weights[3] * cubic.end.x,
      y: weights[0] * cubic.start.y + weights[1] * cubic.startControl.y +
        weights[2] * cubic.endControl.y + weights[3] * cubic.end.y
    };
  }

  function fitsSamples(part, fromIndex, toIndex) {
    var cubic = hermite(part, fromIndex, toIndex);
    var index;
    var point;
    for (index = fromIndex + 1; index < toIndex; index++) {
      point = bezierPoint(cubic, (part[index].t - part[fromIndex].t) / (part[toIndex].t - part[fromIndex].t));
      if (Math.abs(point.x - part[index].x) + Math.abs(point.y - part[index].y) > FIT_TOLERANCE) {
        return false;
      }
    }

    return true;
  }

  // The farthest sample after `fromIndex` one cubic still fits: tried from
  // the longest span down, since most spans fit whole.
  function nextAnchor(part, fromIndex) {
    var toIndex = Math.min(part.length - 1, fromIndex + FIT_SPAN);
    while (toIndex > fromIndex + 1 && !fitsSamples(part, fromIndex, toIndex)) {
      toIndex--;
    }

    return toIndex;
  }

  function anchorIndices(part) {
    var anchors = [0];
    while (anchors[anchors.length - 1] < part.length - 1) {
      anchors.push(nextAnchor(part, anchors[anchors.length - 1]));
    }

    return anchors;
  }

  // Path points [x, y, inX, inY, outX, outY]: anchor, then the left
  // (incoming) and right (outgoing) Bézier handles.
  function pathPoints(part) {
    var anchors = anchorIndices(part);
    var points = [];
    var anchorIndex;
    var anchor;
    var incoming;
    var outgoing;
    for (anchorIndex = 0; anchorIndex < anchors.length; anchorIndex++) {
      anchor = part[anchors[anchorIndex]];
      incoming = anchorIndex > 0 ? hermite(part, anchors[anchorIndex - 1], anchors[anchorIndex]).endControl : anchor;
      outgoing = anchorIndex < anchors.length - 1 ?
        hermite(part, anchors[anchorIndex], anchors[anchorIndex + 1]).startControl : anchor;
      points.push([anchor.x, anchor.y, incoming.x, incoming.y, outgoing.x, outgoing.y]);
    }

    return points;
  }

  function familyCurves(axis, lens, canvas, rayCount) {
    var basis = pencilBasis(unit3(axis));
    var angles = planeAngles(basis, lens, canvas, rayCount);
    var farDistance = farDistanceFor(canvas);
    var reach = reachFor(lens, canvas);
    var curves = [];
    var angleIndex;
    var runs;
    var runIndex;
    for (angleIndex = 0; angleIndex < angles.length; angleIndex++) {
      runs = sampledRuns(circleAt(basis, angles[angleIndex]), lens, LINE_SAMPLES, farDistance, reach);
      for (runIndex = 0; runIndex < runs.length; runIndex++) {
        curves = curves.concat(onCanvas(runs[runIndex], canvas));
      }
    }

    return curves;
  }

  // The top, left and right families as path point lists (see pathPoints).
  /**
   * @param {Camera} camera
   * @param {number} canvasUnit
   * @param {number} curveK
   * @param {Canvas} canvas
   * @param {number} rayCount
   */
  function curveLists(camera, canvasUnit, curveK, canvas, rayCount) {
    var lens = lensFor(camera, canvasUnit, curveK);
    var axes = geometry.axisDirections(camera.rotation);
    var parts = familyCurves(axes.top, lens, canvas, rayCount)
      .concat(familyCurves(axes.left, lens, canvas, rayCount))
      .concat(familyCurves(axes.right, lens, canvas, rayCount));
    var lists = [];
    var partIndex;
    for (partIndex = 0; partIndex < parts.length; partIndex++) {
      lists.push(pathPoints(parts[partIndex]));
    }

    return lists;
  }

  // Path point lists as polylines ([x, y] each), every Bézier cut in `steps`.
  function flatten(lists, steps) {
    var polylines = [];
    var listIndex;
    for (listIndex = 0; listIndex < lists.length; listIndex++) {
      polylines.push(flattenList(lists[listIndex], steps));
    }

    return polylines;
  }

  function flattenList(list, steps) {
    var polyline = [[list[0][0], list[0][1]]];
    var pointIndex;
    var stepIndex;
    var cubic;
    var point;
    for (pointIndex = 1; pointIndex < list.length; pointIndex++) {
      cubic = {
        start: { x: list[pointIndex - 1][0], y: list[pointIndex - 1][1] },
        startControl: { x: list[pointIndex - 1][4], y: list[pointIndex - 1][5] },
        endControl: { x: list[pointIndex][2], y: list[pointIndex][3] },
        end: { x: list[pointIndex][0], y: list[pointIndex][1] }
      };
      for (stepIndex = 1; stepIndex <= steps; stepIndex++) {
        point = bezierPoint(cubic, stepIndex / steps);
        polyline.push([point.x, point.y]);
      }
    }

    return polyline;
  }

  // A curved grid's handles as a straight grid would place the same
  // directions with focal distance `radius`, so geometry.cameraFromGrid
  // reads its rotations. null when a handle is off the sphere (its θ is lost).
  function straightHandles(handles, lens, radius) {
    var straight = { centerOfVision: handles.centerOfVision };
    var names = ['left', 'top', 'right'];
    var nameIndex;
    for (nameIndex = 0; nameIndex < names.length; nameIndex++) {
      if (!geometry.isFinitePoint(handles[names[nameIndex]])) {
        return null;
      }
      straight[names[nameIndex]] = straightPoint(unproject(handles[names[nameIndex]], lens),
        lens.centerOfVision, radius);
    }

    return straight;
  }

  function straightPoint(direction, centerOfVision, radius) {
    if (Math.abs(direction.z) <= Math.sin(geometry.ANGLE_EPSILON)) {
      return geometry.pointAtInfinity(geometry.unitVector(direction), centerOfVision);
    }

    return {
      x: centerOfVision.x + radius * direction.x / direction.z,
      y: centerOfVision.y + radius * direction.y / direction.z
    };
  }

  return {
    isStraight: isStraight,
    radial: radial,
    radialInverse: radialInverse,
    maxTheta: maxTheta,
    maxFovRadians: maxFovRadians,
    radiusFor: radiusFor,
    fovFor: fovFor,
    project: project,
    unproject: unproject,
    lensFor: lensFor,
    vanishingPoints: vanishingPoints,
    curveLists: curveLists,
    flatten: flatten,
    straightHandles: straightHandles
  };
}());
