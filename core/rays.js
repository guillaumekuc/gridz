// Straight grid lines (docs/03-rays-and-clipping.md). Every line is a plane
// through the eye that holds one of the scene's three axes, cut by the page:
// the planes of one axis meet at its vanishing point, or draw parallels when
// it is at infinity. They turn around the axis by equal angles in space,
// counted from a plane through a second axis, so the lines joining two
// vanishing points (the horizon first) are always among them. curves.js
// takes its planes from here too. No Photoshop calls, ES3 only.
/* exported Gridz */
var Gridz = Gridz || /** @type {typeof Gridz} */ ({});

Gridz.rays = (function () {
  var geometry = Gridz.geometry;
  var HALF_TURN = Math.PI;
  var QUARTER_TURN = Math.PI / 2;
  // The step is halved at most this many times (a very narrow field of view).
  var MAX_HALVINGS = 12;
  // A line on the edge of the canvas counts as reaching it (in steps).
  var STEP_TOLERANCE = 1e-9;
  // A shorter segment (px) only touches a corner.
  var SHORTEST_SEGMENT = 1e-6;
  // A handle is its vanishing point in whole pixels: this near is the same.
  var HANDLE_TOLERANCE = 1;

  function dot(first, second) {
    return first.x * second.x + first.y * second.y + first.z * second.z;
  }

  function cross(first, second) {
    return {
      x: first.y * second.z - first.z * second.y,
      y: first.z * second.x - first.x * second.z,
      z: first.x * second.y - first.y * second.x
    };
  }

  // The unit vector square to the family's axis at `angle` around it.
  function acrossAt(family, angle) {
    var cosine = Math.cos(angle);
    var sine = Math.sin(angle);

    return {
      x: cosine * family.first.x + sine * family.second.x,
      y: cosine * family.first.y + sine * family.second.y,
      z: cosine * family.first.z + sine * family.second.z
    };
  }

  // The top, left and right families: the axis the planes turn around, then
  // the axes in the planes at 0° and at 90°.
  /**
   * @param {{left: Vector3, top: Vector3, right: Vector3}} axes
   * @returns {LineFamily[]}
   */
  function familiesOf(axes) {
    return [
      { axis: axes.top, first: axes.left, second: axes.right },
      { axis: axes.left, first: axes.right, second: axes.top },
      { axis: axes.right, first: axes.top, second: axes.left }
    ];
  }

  // Steps in a quarter turn: a whole number, so 0° and 90° are both lines.
  // rayCount / 2 lines for a family seen all around (half a turn). When the
  // canvas sees less, the step is halved until about as many show: the lines
  // there stay when it changes.
  /**
   * @param {number} extent the angle around the axis the canvas sees
   * @param {number} rayCount
   * @returns {number}
   */
  function quarterSteps(extent, rayCount) {
    var steps = Math.max(1, Math.round(rayCount / 4));
    var halvings = Math.round(Math.log(HALF_TURN / extent) / Math.LN2);

    return steps * Math.pow(2, Math.max(0, Math.min(MAX_HALVINGS, halvings)));
  }

  // The line at 90° joins two vanishing points, and so is the line at 0° of
  // another family, which draws it: twice would show stronger.
  function isDrawnByAnother(stepIndex, stepsInQuarter) {
    return Math.abs(stepIndex) % (2 * stepsInQuarter) === stepsInQuarter;
  }

  // The angles around the family's axis that `directions` (the canvas center
  // first, then its corners) span: under half a turn when the vanishing
  // point is off the canvas.
  /**
   * @param {LineFamily} family
   * @param {Vector3[]} directions
   */
  function spanOf(family, directions) {
    var center = angleAround(family, directions[0]);
    var span = { start: center, end: center };
    var directionIndex;
    var angle;
    for (directionIndex = 1; directionIndex < directions.length; directionIndex++) {
      angle = center + geometry.wrapToHalfTurn(angleAround(family, directions[directionIndex]) - center);
      span.start = Math.min(span.start, angle);
      span.end = Math.max(span.end, angle);
    }

    return span;
  }

  function angleAround(family, direction) {
    return Math.atan2(dot(direction, family.second), dot(direction, family.first));
  }

  /**
   * @param {Canvas} canvas
   * @returns {Point[]}
   */
  function centerAndCorners(canvas) {
    return [
      { x: canvas.width / 2, y: canvas.height / 2 },
      { x: 0, y: 0 },
      { x: canvas.width, y: 0 },
      { x: canvas.width, y: canvas.height },
      { x: 0, y: canvas.height }
    ];
  }

  function isOnCanvas(point, canvas) {
    return point.x >= 0 && point.x <= canvas.width && point.y >= 0 && point.y <= canvas.height;
  }

  function turnedZ(vector, angle) {
    var cosine = Math.cos(angle);
    var sine = Math.sin(angle);

    return {
      x: cosine * vector.x - sine * vector.y,
      y: sine * vector.x + cosine * vector.y,
      z: vector.z
    };
  }

  // The camera on the page: the eye is `radius` in front of its center of
  // vision, the axes turned by rz.
  function viewFor(camera, canvasUnit) {
    var axes = geometry.axisDirections(camera.rotation);

    return {
      center: camera.centerOfVision,
      radius: geometry.radiusFor(camera.fovRadians, canvasUnit),
      families: familiesOf({
        left: turnedZ(axes.left, camera.rotation.z),
        top: turnedZ(axes.top, camera.rotation.z),
        right: turnedZ(axes.right, camera.rotation.z)
      })
    };
  }

  // Where the axis meets the page, not rounded; null at infinity (as
  // geometry.vanishingPoints decides it).
  function exactPoint(axis, view) {
    if (Math.abs(axis.z) <= Math.sin(geometry.ANGLE_EPSILON)) {
      return null;
    }

    return {
      x: view.center.x + view.radius * axis.x / axis.z,
      y: view.center.y + view.radius * axis.y / axis.z
    };
  }

  function canvasDirections(view, canvas) {
    var points = centerAndCorners(canvas);
    var directions = [];
    var pointIndex;
    for (pointIndex = 0; pointIndex < points.length; pointIndex++) {
      directions.push({
        x: points[pointIndex].x - view.center.x,
        y: points[pointIndex].y - view.center.y,
        z: view.radius
      });
    }

    return directions;
  }

  // The family's lines that reach the canvas: steps firstIndex to lastIndex,
  // `quarter` of them in 90°. A vanishing point on the canvas: half a turn,
  // each line being a full one.
  function stepsFor(family, view, canvas, rayCount) {
    var point = exactPoint(family.axis, view);
    var quarter;
    var span;
    if (point !== null && isOnCanvas(point, canvas)) {
      quarter = quarterSteps(HALF_TURN, rayCount);

      return { quarter: quarter, firstIndex: 0, lastIndex: 2 * quarter - 1 };
    }

    span = spanOf(family, canvasDirections(view, canvas));
    quarter = quarterSteps(span.end - span.start, rayCount);

    return {
      quarter: quarter,
      firstIndex: Math.ceil(span.start / QUARTER_TURN * quarter - STEP_TOLERANCE),
      lastIndex: Math.floor(span.end / QUARTER_TURN * quarter + STEP_TOLERANCE)
    };
  }

  // The plane at `angle` cut by the page: a point of the line and its unit
  // direction, or null for the plane parallel to the page.
  function lineAt(family, view, angle) {
    var normal = cross(family.axis, acrossAt(family, angle));
    var flat = Math.sqrt(normal.x * normal.x + normal.y * normal.y);
    var distance;
    if (flat < STEP_TOLERANCE) {
      return null;
    }

    distance = -view.radius * normal.z / (flat * flat);

    return {
      point: { x: view.center.x + distance * normal.x, y: view.center.y + distance * normal.y },
      direction: { x: -normal.y / flat, y: normal.x / flat }
    };
  }

  // Narrows range (along the line) to where 0 <= start + slope·t <= size.
  function clipSide(range, start, slope, size) {
    var toZero;
    var toSize;
    if (Math.abs(slope) < 1e-12) {
      if (start < 0 || start > size) {
        range.end = -Infinity;
      }

      return;
    }

    toZero = -start / slope;
    toSize = (size - start) / slope;
    range.start = Math.max(range.start, Math.min(toZero, toSize));
    range.end = Math.min(range.end, Math.max(toZero, toSize));
  }

  // The part of a line inside the canvas, as [[x, y], [x, y]], or null when
  // the line misses it or only touches a corner.
  function clipToCanvas(line, canvas) {
    var range = { start: -Infinity, end: Infinity };
    clipSide(range, line.point.x, line.direction.x, canvas.width);
    clipSide(range, line.point.y, line.direction.y, canvas.height);
    if (!(range.end - range.start > SHORTEST_SEGMENT)) {
      return null;
    }

    return [
      [line.point.x + range.start * line.direction.x, line.point.y + range.start * line.direction.y],
      [line.point.x + range.end * line.direction.x, line.point.y + range.end * line.direction.y]
    ];
  }

  function familySegments(family, view, canvas, rayCount) {
    var steps = stepsFor(family, view, canvas, rayCount);
    var segments = [];
    var stepIndex;
    var line;
    var segment;
    for (stepIndex = steps.firstIndex; stepIndex <= steps.lastIndex; stepIndex++) {
      line = isDrawnByAnother(stepIndex, steps.quarter) ? null :
        lineAt(family, view, stepIndex * QUARTER_TURN / steps.quarter);
      segment = line === null ? null : clipToCanvas(line, canvas);
      if (segment !== null) {
        segments.push(segment);
      }
    }

    return segments;
  }

  // The grid's lines as segments across the canvas: top, left, then right.
  /**
   * @param {Camera} camera
   * @param {number} canvasUnit
   * @param {Canvas} canvas
   * @param {number} rayCount
   * @returns {PointLists}
   */
  function gridSegments(camera, canvasUnit, canvas, rayCount) {
    var view = viewFor(camera, canvasUnit);
    var segments = [];
    var familyIndex;
    for (familyIndex = 0; familyIndex < view.families.length; familyIndex++) {
      segments = segments.concat(familySegments(view.families[familyIndex], view, canvas, rayCount));
    }

    return segments;
  }

  // The page angles (radians) of the family's lines, the one another family
  // draws included.
  function pageAngles(family, view, canvas, rayCount) {
    var steps = stepsFor(family, view, canvas, rayCount);
    var angles = [];
    var stepIndex;
    var line;
    for (stepIndex = steps.firstIndex; stepIndex <= steps.lastIndex; stepIndex++) {
      line = lineAt(family, view, stepIndex * QUARTER_TURN / steps.quarter);
      if (line !== null) {
        angles.push(Math.atan2(line.direction.y, line.direction.x));
      }
    }

    return angles;
  }

  // The fan of grid lines out of `handle` (a vanishing point in whole
  // pixels), the lines a guide can lie on: { point, angles }, point being
  // where they meet exactly. null when the grid has no vanishing point there.
  /**
   * @param {Point} handle
   * @param {Camera} camera
   * @param {number} canvasUnit
   * @param {Canvas} canvas
   * @param {number} rayCount
   */
  function fanThrough(handle, camera, canvasUnit, canvas, rayCount) {
    var view = viewFor(camera, canvasUnit);
    var familyIndex;
    var point;
    for (familyIndex = 0; familyIndex < view.families.length; familyIndex++) {
      point = exactPoint(view.families[familyIndex].axis, view);
      if (point !== null && Math.abs(point.x - handle.x) < HANDLE_TOLERANCE &&
        Math.abs(point.y - handle.y) < HANDLE_TOLERANCE) {
        return { point: point, angles: pageAngles(view.families[familyIndex], view, canvas, rayCount) };
      }
    }

    return null;
  }

  // Between two line directions, half a turn apart being the same line.
  function lineAngleGap(first, second) {
    var gap = Math.abs(first - second) % Math.PI;

    return Math.min(gap, Math.PI - gap);
  }

  // ES3 (ExtendScript): no Array indexOf.
  function contains(list, value) {
    var listIndex;
    for (listIndex = 0; listIndex < list.length; listIndex++) {
      if (list[listIndex] === value) {
        return true;
      }
    }

    return false;
  }

  // Index in `angles` of the line nearest `angle`, skipping the indices in
  // `taken`; -1 when none is left.
  function nearestAngle(angles, angle, taken) {
    var best = -1;
    var angleIndex;
    for (angleIndex = 0; angleIndex < angles.length; angleIndex++) {
      if (!contains(taken || [], angleIndex) &&
        (best === -1 || lineAngleGap(angles[angleIndex], angle) < lineAngleGap(angles[best], angle))) {
        best = angleIndex;
      }
    }

    return best;
  }

  return {
    familiesOf: familiesOf,
    acrossAt: acrossAt,
    spanOf: spanOf,
    quarterSteps: quarterSteps,
    isDrawnByAnother: isDrawnByAnother,
    centerAndCorners: centerAndCorners,
    isOnCanvas: isOnCanvas,
    gridSegments: gridSegments,
    fanThrough: fanThrough,
    nearestAngle: nearestAngle
  };
}());
