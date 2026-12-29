// Built from Host/gridz.jsx, Host/photoshop.jsx and core/ by `npm run build`.
// Edit those, not this file.
// Gridz in Photoshop: the one global, `Gridz`, is a Facade the panel calls
// through evalScript ('Gridz.update()'). It keeps the camera the panel last
// sent, runs the core maths (../core) and draws through the Photoshop adapter.
// Gridz geometry: the camera (center of vision, field of view, three rotations) and its
// three vanishing points, both ways. No Photoshop calls and ES3 only, so the
// same file runs in ExtendScript, in Node (tests) and in later hosts.
// Maths: docs/ in the repo.
/* exported Gridz */
var Gridz = Gridz || /** @type {typeof Gridz} */ ({});

Gridz.geometry = (function () {
  // 0.01°: angles this close count as equal (a vanishing point at the center of vision
  // or at infinity). After a Grab they come from atan, never exactly 0 or 90°.
  var ANGLE_EPSILON = 0.01 * Math.PI / 180;
  var NEAR_ZERO_EPSILON = 0.0001;
  // cos(90°) is 6e-17, not 0: below this a rotation term is a rounding left-over.
  var NEGLIGIBLE_FACTOR = 1e-9;

  function toRadians(degrees) {
    return degrees * Math.PI / 180;
  }

  function toDegrees(radians) {
    return radians * 180 / Math.PI;
  }

  // ExtendScript (ES3) has no Math.sign.
  function signOf(value) {
    return (Number(value > 0) - Number(value < 0)) || +value;
  }

  function isAngle(angle, target) {
    return Math.abs(angle - target) < ANGLE_EPSILON;
  }

  function isHalfTurn(angle) {
    return isAngle(angle, Math.PI) || isAngle(angle, -Math.PI);
  }

  function isNearZero(value) {
    return Math.abs(value) < NEAR_ZERO_EPSILON;
  }

  // rx and rx ± 180° give the same grid: keep the one closest to the previous
  // value, within ±180°. No loop: an infinite or huge angle used to hang
  // Photoshop here (host code runs on its main thread).
  function nearestHalfTurn(angle, previous) {
    var result = angle;
    if (!isFinite(angle)) {
      return angle;
    }
    if (isFinite(previous)) {
      result -= Math.PI * Math.round((result - previous) / Math.PI);
    }
    if (result > Math.PI + ANGLE_EPSILON) {
      result -= 2 * Math.PI;
    }
    if (result < -Math.PI - ANGLE_EPSILON) {
      result += 2 * Math.PI;
    }

    return result;
  }

  // Into [-180°, 180°], by remainder, not a loop (see nearestHalfTurn).
  function wrapToHalfTurn(angle) {
    var turn = 2 * Math.PI;
    var result;
    if (!isFinite(angle) || (angle >= -Math.PI && angle <= Math.PI)) {
      return angle;
    }

    result = (angle + Math.PI) % turn;
    if (result < 0) {
      result += turn;
    }

    return result - Math.PI;
  }

  // A canvas point as centered % (as the panel shows the center of vision):
  // 0 is the canvas center, -100/+100 the left/right border on X, the
  // bottom/top border on Y (up is +, unlike pixels).
  /**
   * @param {Point} point
   * @param {Canvas} canvas
   * @returns {Point}
   */
  function centeredFromPixels(point, canvas) {
    var halfWidth = canvas.width / 2;
    var halfHeight = canvas.height / 2;

    return {
      x: halfWidth ? (point.x - halfWidth) / halfWidth * 100 : 0,
      y: halfHeight ? (halfHeight - point.y) / halfHeight * 100 : 0
    };
  }

  /**
   * @param {Point} point
   * @param {Canvas} canvas
   * @returns {Point}
   */
  function pixelsFromCentered(point, canvas) {
    var halfWidth = canvas.width / 2;
    var halfHeight = canvas.height / 2;

    return {
      x: halfWidth + point.x / 100 * halfWidth,
      y: halfHeight - point.y / 100 * halfHeight
    };
  }

  // Half the canvas along the axis the field of view is measured on.
  /**
   * @param {Canvas} canvas
   * @param {FovAxis} axis
   * @returns {number | undefined}
   */
  function canvasUnitFor(canvas, axis) {
    if (axis === 'h') {
      return (1 / 2) * canvas.width;
    }
    if (axis === 'v') {
      return (1 / 2) * canvas.height;
    }
    if (axis === 'k') {
      return Math.round((1 / 2) * Math.sqrt(
        Math.pow(canvas.height, 2) + Math.pow(canvas.width, 2)
      ));
    }

    return undefined;
  }

  // Radius of the 90° circle, in pixels: the focal distance.
  /**
   * @param {number} fovRadians
   * @param {number} canvasUnit
   * @returns {number}
   */
  function radiusFor(fovRadians, canvasUnit) {
    var radiusInCanvasUnits = 1 / (Math.tan((1 / 2) * fovRadians));

    return radiusInCanvasUnits * canvasUnit;
  }

  function sumIgnoringNegligible(terms) {
    var sum = 0;
    var termIndex;
    for (termIndex = 0; termIndex < terms.length; termIndex++) {
      if (Math.abs(terms[termIndex].factor) > NEGLIGIBLE_FACTOR) {
        sum += terms[termIndex].factor * terms[termIndex].value;
      }
    }

    return sum;
  }

  // A vanishing point at infinity is stored as ±Infinity coordinates. Turning
  // it back would give Infinity - Infinity (NaN): drop the terms whose factor
  // is only a rounding left-over, so the direction survives.
  function rotateInfinite(offset, cosine, sine) {
    return {
      x: sumIgnoringNegligible([
        { factor: cosine, value: offset.x },
        { factor: -sine, value: offset.y }
      ]),
      y: sumIgnoringNegligible([
        { factor: sine, value: offset.x },
        { factor: cosine, value: offset.y }
      ])
    };
  }

  // The point in the camera's frame: origin at the center of vision, turned back by rz.
  function toCameraFrame(point, centerOfVision, rotationZ) {
    var offset = { x: point.x - centerOfVision.x, y: point.y - centerOfVision.y };
    var cosine = Math.cos(-rotationZ);
    var sine = Math.sin(-rotationZ);
    if (!isFinite(offset.x) || !isFinite(offset.y)) {
      return rotateInfinite(offset, cosine, sine);
    }

    return {
      x: cosine * offset.x - sine * offset.y,
      y: sine * offset.x + cosine * offset.y
    };
  }

  // Camera model: the camera is fixed (center of vision = principal point,
  // focal distance from the field of view); rx, ry, rz turn the scene's three
  // axes in front of it. In the camera frame (x right, y down on screen, z
  // forward), ry turns them about the vertical, then rx about the camera's
  // horizontal axis; rz turns the image about the center of vision. Each axis
  // direction projects to its vanishing point; rx moves the horizon off the
  // center of vision by radius·tan rx (docs/02-vanishing-points.md).
  // A trig value under this is a rounding left-over (cos 90° is 6e-17).
  var TRIG_EPSILON = 1e-12;
  // A direction this flat (z of a unit vector) vanishes at infinity: the
  // same 0.01° as ANGLE_EPSILON.
  var INFINITY_Z = Math.sin(ANGLE_EPSILON);

  function cleanTrig(value) {
    return Math.abs(value) < TRIG_EPSILON ? 0 : value;
  }

  // The scene's left, top and right axes in the camera frame, before rz.
  function axisDirections(rotation) {
    var cosX = cleanTrig(Math.cos(rotation.x));
    var sinX = cleanTrig(Math.sin(rotation.x));
    var cosY = cleanTrig(Math.cos(rotation.y));
    var sinY = cleanTrig(Math.sin(rotation.y));

    return {
      left: { x: -cosY, y: sinY * sinX, z: sinY * cosX },
      top: { x: 0, y: -cosX, z: sinX },
      right: { x: sinY, y: cosY * sinX, z: cosY * cosX }
    };
  }

  function turned(vector, angle) {
    var cosine = cleanTrig(Math.cos(angle));
    var sine = cleanTrig(Math.sin(angle));

    return {
      x: cosine * vector.x - sine * vector.y,
      y: sine * vector.x + cosine * vector.y
    };
  }

  function unit(vector) {
    var length = Math.sqrt(vector.x * vector.x + vector.y * vector.y);

    return length === 0 ? { x: 0, y: 0 } : { x: vector.x / length, y: vector.y / length };
  }

  // A point at infinity keeps the ±Infinity coordinates the rest of Gridz
  // reads (a coordinate the direction does not reach stays the center of
  // vision's), plus its direction on screen.
  /**
   * @param {Point} direction
   * @param {Point} centerOfVision
   * @returns {VanishingPoint}
   */
  function pointAtInfinity(direction, centerOfVision) {
    return {
      x: Math.abs(direction.x) > INFINITY_Z ? signOf(direction.x) * Infinity : centerOfVision.x,
      y: Math.abs(direction.y) > INFINITY_Z ? signOf(direction.y) * Infinity : centerOfVision.y,
      direction: direction
    };
  }

  function projected(direction, centerOfVision, frame) {
    var length = Math.sqrt(direction.x * direction.x + direction.y * direction.y +
      direction.z * direction.z);
    var onScreen;
    if (Math.abs(direction.z) <= INFINITY_Z * length) {
      return pointAtInfinity(unit(turned(direction, frame.rotationZ)), centerOfVision);
    }

    onScreen = turned({
      x: direction.x / direction.z * frame.radius,
      y: direction.y / direction.z * frame.radius
    }, frame.rotationZ);

    return {
      x: Math.round(centerOfVision.x + onScreen.x),
      y: Math.round(centerOfVision.y + onScreen.y)
    };
  }

  // camera: { centerOfVision: {x, y}, fovRadians, rotation: {x, y, z} } in radians.
  /**
   * @param {Camera} camera
   * @param {number} canvasUnit
   * @returns {VanishingPoints}
   */
  function vanishingPoints(camera, canvasUnit) {
    var frame = {
      radius: radiusFor(camera.fovRadians, canvasUnit),
      rotationZ: camera.rotation.z
    };
    var centerOfVision = camera.centerOfVision;
    var axes = axisDirections(camera.rotation);

    return {
      radius: frame.radius,
      centerOfVision: { x: centerOfVision.x, y: centerOfVision.y },
      left: projected(axes.left, centerOfVision, frame),
      top: projected(axes.top, centerOfVision, frame),
      right: projected(axes.right, centerOfVision, frame)
    };
  }

  /**
   * @param {Point} point
   * @returns {boolean}
   */
  function isFinitePoint(point) {
    return isFinite(point.x) && isFinite(point.y);
  }

  // The screen direction of a point at infinity: the one it carries, else
  // the signs of its infinite coordinates.
  function directionOf(point) {
    if (point.direction) {
      return unit(point.direction);
    }

    return unit({
      x: isFinite(point.x) ? 0 : signOf(point.x),
      y: isFinite(point.y) ? 0 : signOf(point.y)
    });
  }

  // A vanishing point in the camera frame (origin at the center of vision,
  // turned back by rz): finite, or ±Infinity along its turned direction.
  function inCameraFrame(point, centerOfVision, rotationZ) {
    var direction;
    if (isFinitePoint(point)) {
      return turned({ x: point.x - centerOfVision.x, y: point.y - centerOfVision.y }, -rotationZ);
    }

    direction = turned(directionOf(point), -rotationZ);

    return {
      x: Math.abs(direction.x) > INFINITY_Z ? signOf(direction.x) * Infinity : 0,
      y: Math.abs(direction.y) > INFINITY_Z ? signOf(direction.y) * Infinity : 0,
      direction: direction
    };
  }

  // rz from the horizon through the left and right vanishing points, over the
  // full turn: the right point left of the center of vision means the grid is upside down.
  function horizonRotation(points, slope) {
    var rotationZ = Math.atan(slope);
    var isRightBehind = points.right.x < points.centerOfVision.x;
    if (isRightBehind && points.right.y > points.centerOfVision.y) {
      return rotationZ + Math.PI;
    }
    if (isRightBehind && points.right.y < points.centerOfVision.y) {
      return rotationZ - Math.PI;
    }

    return rotationZ;
  }

  // Of an angle and its half turn, the one nearest the previous rz.
  function nearestOrientation(angle, previous) {
    var flipped = wrapToHalfTurn(angle + Math.PI);
    var kept = wrapToHalfTurn(angle);
    if (!isFinite(previous)) {
      return kept;
    }

    return Math.abs(wrapToHalfTurn(flipped - previous)) <
      Math.abs(wrapToHalfTurn(kept - previous)) ? flipped : kept;
  }

  function isAtCenter(point, centerOfVision) {
    return isFinitePoint(point) && isNearZero(point.x - centerOfVision.x) &&
      isNearZero(point.y - centerOfVision.y);
  }

  // rz of a drawn grid: the horizon through the left and right points; else
  // perpendicular to the vertical (center of vision to the top point, or the
  // top point's direction at infinity); else the previous one (top point on
  // the center of vision: the horizon is at infinity).
  function gridRotationZ(points, previousZ) {
    var centerOfVision = points.centerOfVision;
    var vertical;
    if (isFinitePoint(points.left) && isFinitePoint(points.right) &&
      !(isNearZero(points.right.x - points.left.x) && isNearZero(points.right.y - points.left.y))) {
      return nearestOrientation(
        Math.atan2(points.right.y - points.left.y, points.right.x - points.left.x), previousZ);
    }
    if (isAtCenter(points.top, centerOfVision)) {
      return isFinite(previousZ) ? previousZ : 0;
    }

    vertical = isFinitePoint(points.top) ?
      { x: points.top.x - centerOfVision.x, y: points.top.y - centerOfVision.y } :
      directionOf(points.top);

    return nearestOrientation(Math.atan2(vertical.y, vertical.x) + Math.PI / 2, previousZ);
  }

  function distanceFromCenter(point, centerOfVision) {
    return Math.sqrt(Math.pow(point.x - centerOfVision.x, 2) + Math.pow(point.y - centerOfVision.y, 2));
  }

  // Two vanishing points of perpendicular axes, seen from the center of
  // vision: (a - c)·(b - c) = -radius². Points are whole pixels, so of the
  // usable pairs the nearest one is the most precise (a far point's rounding
  // weighs on the product by the other's distance).
  // One pair's radius and how far its farther point is, or null.
  function pairRadius(first, second, centerOfVision) {
    var product;
    if (!(first && second && isFinitePoint(first) && isFinitePoint(second)) ||
      isAtCenter(first, centerOfVision) || isAtCenter(second, centerOfVision)) {
      return null;
    }

    product = -((first.x - centerOfVision.x) * (second.x - centerOfVision.x) +
      (first.y - centerOfVision.y) * (second.y - centerOfVision.y));
    if (!(product > NEAR_ZERO_EPSILON)) {
      return null;
    }

    return {
      radius: Math.sqrt(product),
      reach: Math.max(distanceFromCenter(first, centerOfVision),
        distanceFromCenter(second, centerOfVision))
    };
  }

  function radiusFromPoints(points) {
    var pairs = [['left', 'right'], ['left', 'top'], ['top', 'right']];
    var best = { radius: undefined, reach: Infinity };
    var pairIndex;
    var candidate;
    for (pairIndex = 0; pairIndex < pairs.length; pairIndex++) {
      candidate = pairRadius(points[pairs[pairIndex][0]], points[pairs[pairIndex][1]],
        points.centerOfVision);
      if (candidate !== null && candidate.reach < best.reach) {
        best = candidate;
      }
    }

    return best.radius;
  }

  // ry from a side point on the horizon (radius / cos rx from the center of
  // vision along it), or, with rx at ±90° (both side points at infinity),
  // from their direction; previous keeps the half turn.
  function rotationYFrom(frame, radius, rotationX, previousY) {
    var cosX = cleanTrig(Math.cos(rotationX));
    var sinX = cleanTrig(Math.sin(rotationX));
    var rotationY;
    if (Math.abs(cosX) > INFINITY_Z) {
      // the farther side point: whole pixels hurt a near one most
      rotationY = Math.abs(frame.left.x) >= Math.abs(frame.right.x) || isNaN(frame.right.x) ?
        Math.atan(frame.left.x * cosX / radius) + Math.PI / 2 :
        Math.atan(frame.right.x * cosX / radius);
    } else if (frame.right.direction) {
      rotationY = Math.atan2(frame.right.direction.x, frame.right.direction.y * sinX);
    } else if (frame.left.direction) {
      rotationY = Math.atan2(frame.left.direction.y * sinX, -frame.left.direction.x);
    } else {
      rotationY = previousY;
    }

    return isFinite(previousY) ? nearestHalfTurn(rotationY, previousY) : rotationY;
  }

  // rx from the top point (radius / tan rx from the center of vision), or,
  // when the horizon is farther (top point within a radius), from the
  // horizon (radius·tan rx): the far one is less hurt by whole pixels.
  function rotationXFrom(frame, radius) {
    var side = isFinitePoint(frame.left) ? frame.left : frame.right;
    if (isFinitePoint(frame.top) && Math.abs(frame.top.y) < radius && isFinitePoint(side)) {
      return Math.atan(side.y / radius);
    }

    return Math.atan(frame.top.y / radius) + Math.PI / 2;
  }

  // The camera back from the points of a drawn grid (or matched vanishing
  // points with their center of vision). previous: the camera before (its
  // field of view when fewer than two points are finite, and the half turns).
  /**
   * @param {VanishingPoints | {centerOfVision: Point, left: VanishingPoint, top: VanishingPoint, right: VanishingPoint}} points
   * @param {number} canvasUnit
   * @param {Partial<Camera>} previous
   * @returns {Camera}
   */
  function cameraFromGrid(points, canvasUnit, previous) {
    var previousRotation = previous.rotation || /** @type {Partial<Rotation>} */ ({});
    var rotationZ = gridRotationZ(points, previousRotation.z);
    var centerOfVision = points.centerOfVision;
    var safeUnit = isNearZero(canvasUnit) ? 1 : canvasUnit;
    var radius = radiusFromPoints(points) ||
      (safeUnit / Math.tan(previous.fovRadians / 2)) || safeUnit;
    var frame = {
      left: inCameraFrame(points.left, centerOfVision, rotationZ),
      top: inCameraFrame(points.top, centerOfVision, rotationZ),
      right: inCameraFrame(points.right, centerOfVision, rotationZ)
    };
    var rotationX = rotationXFrom(frame, radius);
    if (isFinite(previousRotation.x)) {
      rotationX = nearestHalfTurn(rotationX, previousRotation.x);
    }

    return {
      canvasUnit: safeUnit,
      centerOfVision: { x: centerOfVision.x, y: centerOfVision.y },
      fovRadians: 2 * Math.atan(safeUnit / radius),
      rotation: {
        x: rotationX,
        y: rotationYFrom(frame, radius, rotationX, previousRotation.y),
        z: rotationZ
      }
    };
  }

  // How the frame moved the grid (crop, canvas size, image size, rotation):
  // a similarity that takes the old center of vision to the new one, scales
  // by the focal distance ratio and turns by the rz difference. before and
  // after: { centerOfVision, radius, rotationZ }.
  /**
   * @param {{centerOfVision: Point, radius: number, rotationZ: number}} before
   * @param {{centerOfVision: Point, radius: number, rotationZ: number}} after
   * @returns {FrameChange}
   */
  function frameChange(before, after) {
    return {
      from: before.centerOfVision,
      to: after.centerOfVision,
      scale: after.radius / before.radius,
      angle: after.rotationZ - before.rotationZ
    };
  }

  // A camera kept only as { centerOfVision, fovRadians, axis } (a printed
  // grid's group name) moved by the frame change: its focal distance scales,
  // and its field of view is read on the new canvas, same axis.
  /**
   * @param {Perspective} perspective
   * @param {FrameChange} change
   * @param {Canvas} oldCanvas
   * @param {Canvas} newCanvas
   * @returns {Perspective}
   */
  function reframedPerspective(perspective, change, oldCanvas, newCanvas) {
    var offset = {
      x: perspective.centerOfVision.x - change.from.x,
      y: perspective.centerOfVision.y - change.from.y
    };
    var cosine = Math.cos(change.angle);
    var sine = Math.sin(change.angle);
    var radius = change.scale *
      radiusFor(perspective.fovRadians, canvasUnitFor(oldCanvas, perspective.axis));

    return {
      centerOfVision: {
        x: change.to.x + change.scale * (cosine * offset.x - sine * offset.y),
        y: change.to.y + change.scale * (sine * offset.x + cosine * offset.y)
      },
      fovRadians: 2 * Math.atan(canvasUnitFor(newCanvas, perspective.axis) / radius),
      axis: perspective.axis
    };
  }

  // The camera after Photoshop moved the document's frame. Photoshop turns a
  // vanishing point at infinity into NaN when it moves the path, so only the
  // center of vision is read back (move.centerOfVision); the focal distance
  // scales with the image (move.scale), rz turns with the canvas (move.angle,
  // clockwise on screen), rx and ry stay.
  /**
   * @param {Camera} camera
   * @param {number} oldCanvasUnit
   * @param {number} newCanvasUnit
   * @param {FrameMove} move
   * @returns {Camera}
   */
  function movedCamera(camera, oldCanvasUnit, newCanvasUnit, move) {
    var radius = move.scale * radiusFor(camera.fovRadians, oldCanvasUnit);

    return {
      canvasUnit: newCanvasUnit,
      centerOfVision: { x: move.centerOfVision.x, y: move.centerOfVision.y },
      fovRadians: 2 * Math.atan(newCanvasUnit / radius),
      rotation: {
        x: camera.rotation.x,
        y: camera.rotation.y,
        z: wrapToHalfTurn(camera.rotation.z + move.angle)
      }
    };
  }

  return {
    ANGLE_EPSILON: ANGLE_EPSILON,
    movedCamera: movedCamera,
    NEAR_ZERO_EPSILON: NEAR_ZERO_EPSILON,
    toRadians: toRadians,
    toDegrees: toDegrees,
    signOf: signOf,
    isAngle: isAngle,
    isHalfTurn: isHalfTurn,
    isNearZero: isNearZero,
    nearestHalfTurn: nearestHalfTurn,
    wrapToHalfTurn: wrapToHalfTurn,
    centeredFromPixels: centeredFromPixels,
    pixelsFromCentered: pixelsFromCentered,
    canvasUnitFor: canvasUnitFor,
    radiusFor: radiusFor,
    toCameraFrame: toCameraFrame,
    vanishingPoints: vanishingPoints,
    axisDirections: axisDirections,
    pointAtInfinity: pointAtInfinity,
    unitVector: unit,
    isFinitePoint: isFinitePoint,
    directionOf: directionOf,
    inCameraFrame: inCameraFrame,
    horizonRotation: horizonRotation,
    cameraFromGrid: cameraFromGrid,
    frameChange: frameChange,
    reframedPerspective: reframedPerspective
  };
}());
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
// The camera from what the user drew: three vanishing points (Perspective
// Match) or one moved handle (Grab). No Photoshop calls, ES3 only. Failures
// come back as { error: message } for the host to show.
/* exported Gridz */
var Gridz = Gridz || /** @type {typeof Gridz} */ ({});

Gridz.solve = (function () {
  var geometry = Gridz.geometry;
  var PARALLEL_SLOPE_GAP = 0.0001;
  var ERRORS = {
    sameX: 'Unable to match user perspective guides: Left and Right ' +
      'vanishing points have same x-coordinate',
    parallel: 'Unable to match user perspective guides: Lines are parallel',
    outside: 'Unable to match user perspective guides',
    notCamera: 'These three vanishing points cannot come from one camera: ' +
      'their triangle needs every angle under 90°',
    outsideCircle: 'The center of vision must see the two vanishing points ' +
      'at a right angle or more: move it between them, nearer their line',
    twoMoved: 'Grab one point at a time'
  };

  function lineThrough(start, end) {
    var slope;
    if (geometry.isNearZero(start.x - end.x)) {
      return { slope: Infinity, offset: start.x };
    }

    slope = (start.y - end.y) / (start.x - end.x);

    return { slope: slope, offset: start.y - slope * start.x };
  }

  function isParallel(first, second) {
    var isBothVertical = first.slope === Infinity && second.slope === Infinity;

    return isBothVertical ||
      Math.abs(first.slope - second.slope) < PARALLEL_SLOPE_GAP;
  }

  function crossingWithVertical(vertical, other) {
    return {
      x: vertical.offset,
      y: other.slope * vertical.offset + other.offset
    };
  }

  // Where two lines, each through two points, cross. Parallel: undefined
  // coordinates.
  function linesCrossing(firstLine, secondLine) {
    var first = lineThrough(firstLine[0], firstLine[1]);
    var second = lineThrough(secondLine[0], secondLine[1]);
    if (isParallel(first, second)) {
      return { x: undefined, y: undefined };
    }
    if (first.slope === Infinity) {
      return crossingWithVertical(first, second);
    }
    if (second.slope === Infinity) {
      return crossingWithVertical(second, first);
    }

    return {
      x: Math.round((second.offset - first.offset) / (first.slope - second.slope)),
      y: Math.round(
        (first.offset * second.slope - second.offset * first.slope) /
        (second.slope - first.slope)
      )
    };
  }

  // Camera model: with three vanishing points the center of vision is their
  // orthocentre (where the triangle's altitudes meet: each axis is
  // perpendicular to the other two). It exists for an acute triangle only.
  function orthocentre(points) {
    var left = points.left;
    var top = points.top;
    var right = points.right;
    // (h - top)·(right - left) = 0 and (h - left)·(right - top) = 0
    var first = { x: right.x - left.x, y: right.y - left.y };
    var second = { x: right.x - top.x, y: right.y - top.y };
    var firstValue = top.x * first.x + top.y * first.y;
    var secondValue = left.x * second.x + left.y * second.y;
    var determinant = first.x * second.y - first.y * second.x;
    if (geometry.isNearZero(determinant)) {
      return null;
    }

    return {
      x: (firstValue * second.y - first.y * secondValue) / determinant,
      y: (first.x * secondValue - firstValue * second.x) / determinant
    };
  }

  function squaredRadius(first, second, centerOfVision) {
    return -((first.x - centerOfVision.x) * (second.x - centerOfVision.x) +
      (first.y - centerOfVision.y) * (second.y - centerOfVision.y));
  }

  // Perspective Match, first half: the center of vision (the orthocentre),
  // with the horizon's slope. points: { left, top, right }.
  function matchCenterOfVision(points) {
    var centerOfVision;
    if (geometry.isNearZero(points.right.x - points.left.x)) {
      return { error: ERRORS.sameX };
    }

    centerOfVision = orthocentre(points);
    if (centerOfVision === null) {
      return { error: ERRORS.parallel };
    }
    if (!(squaredRadius(points.left, points.right, centerOfVision) > 0 &&
      squaredRadius(points.left, points.top, centerOfVision) > 0)) {
      return { error: ERRORS.notCamera };
    }

    return {
      slope: (points.right.y - points.left.y) / (points.right.x - points.left.x),
      x: Math.round(centerOfVision.x),
      y: Math.round(centerOfVision.y)
    };
  }

  function safeUnitOf(canvasUnit) {
    return geometry.isNearZero(canvasUnit) ? 1 : canvasUnit;
  }

  // Perspective Match, second half: the camera, once the canvas is known.
  function matchCamera(points, centerOfVision, canvasUnit) {
    var withCenterOfVision = {
      centerOfVision: { x: centerOfVision.x, y: centerOfVision.y },
      left: points.left,
      top: points.top,
      right: points.right
    };
    var rotationZ = geometry.horizonRotation(withCenterOfVision, centerOfVision.slope);

    return geometry.cameraFromGrid(withCenterOfVision, safeUnitOf(canvasUnit),
      { rotation: { x: 0, z: rotationZ } });
  }

  // Perspective Match with two vanishing points (left and right): two
  // points do not say where the center of vision is, so it is the guess (the
  // user's center of vision, the canvas center by default). It must see the
  // two points at a right angle or more (inside the circle through them);
  // the horizon's distance from it gives the tilt (rx), and the top point
  // follows.
  function matchTwoPoints(points, guess, canvasUnit) {
    var centerOfVision = { x: Math.round(guess.x), y: Math.round(guess.y) };
    var withCenterOfVision;
    var radiusSquared;
    var rotationZ;
    var horizon;
    var radius;
    var rotationX;
    if (geometry.isNearZero(points.right.x - points.left.x)) {
      return { error: ERRORS.sameX };
    }

    radiusSquared = squaredRadius(points.left, points.right, centerOfVision);
    if (!(radiusSquared > geometry.NEAR_ZERO_EPSILON)) {
      return { error: ERRORS.outsideCircle };
    }

    radius = Math.sqrt(radiusSquared);
    withCenterOfVision = { centerOfVision: centerOfVision, left: points.left, right: points.right };
    rotationZ = geometry.horizonRotation(withCenterOfVision,
      (points.right.y - points.left.y) / (points.right.x - points.left.x));
    horizon = {
      left: geometry.inCameraFrame(points.left, centerOfVision, rotationZ),
      right: geometry.inCameraFrame(points.right, centerOfVision, rotationZ)
    };
    rotationX = Math.atan((horizon.left.y + horizon.right.y) / 2 / radius);

    return {
      canvasUnit: safeUnitOf(canvasUnit),
      centerOfVision: centerOfVision,
      fovRadians: 2 * Math.atan(safeUnitOf(canvasUnit) / radius),
      rotation: {
        x: rotationX,
        y: Math.atan(horizon.left.x * Math.cos(rotationX) / radius) + Math.PI / 2,
        z: rotationZ
      }
    };
  }

  // Perspective Match with one vanishing point (the "left" family): the
  // camera stays (center of vision, field of view and rz: previous's, the
  // panel's); the point's height off the center of vision gives rx (it is on
  // the horizon) and its distance along it ry. On the center of vision: a
  // one-point view (rx 0, ry 90).
  function matchOnePoint(point, previous, canvasUnit) {
    var safeUnit = safeUnitOf(canvasUnit);
    var radius = geometry.radiusFor(previous.fovRadians, safeUnit);
    var rotationZ = previous.rotation.z || 0;
    var centerOfVision = previous.centerOfVision;
    var inFrame;
    var rotationX;
    if (!centerOfVision || !geometry.isFinitePoint(centerOfVision)) {
      centerOfVision = { x: Math.round(point.x), y: Math.round(point.y) };
    }

    inFrame = geometry.inCameraFrame(point, centerOfVision, rotationZ);
    rotationX = Math.atan(inFrame.y / radius);

    return {
      canvasUnit: safeUnit,
      centerOfVision: { x: centerOfVision.x, y: centerOfVision.y },
      fovRadians: previous.fovRadians,
      rotation: {
        x: rotationX,
        y: Math.atan(inFrame.x * Math.cos(rotationX) / radius) + Math.PI / 2,
        z: rotationZ
      }
    };
  }

  function hasMoved(before, after) {
    return after.x !== before.x || after.y !== before.y;
  }

  function movedHandles(before, after) {
    var names = ['centerOfVision', 'left', 'top', 'right'];
    var moved = [];
    var nameIndex;
    for (nameIndex = 0; nameIndex < names.length; nameIndex++) {
      if (hasMoved(before[names[nameIndex]], after[names[nameIndex]])) {
        moved.push(names[nameIndex]);
      }
    }

    return moved;
  }

  // Distance to the center of vision along the handle's own axis (x for the sides, y for
  // the top), signed, in pixels.
  function signedLength(inFrame, axisValue) {
    return geometry.signOf(axisValue) *
      Math.sqrt(Math.pow(inFrame.x, 2) + Math.pow(inFrame.y, 2));
  }

  // acos gives 0 to 180°: the sign of x picks the side. Past ±90° the top
  // point flips into a bottom point, so the sign flips too.
  function topTurn(inFrame) {
    var turn = Math.acos(inFrame.y / signedLength(inFrame, inFrame.y));
    if (inFrame.y < 0) {
      return geometry.signOf(inFrame.x) * turn;
    }

    return -geometry.signOf(inFrame.x) * turn;
  }

  // A side point is on the horizon, radius·tan rx below the center of vision
  // in the camera frame; rx stays, so the point's distance to the center of
  // vision gives its place along the horizon (ry) and its angle the turn
  // (rz). Nearer than the horizon: the nearest place on it.
  function grabbedSide(camera, inFrame, isLeft) {
    var cosX = Math.cos(camera.rotation.x);
    var offset = camera.radius * Math.tan(camera.rotation.x);
    var length = Math.sqrt(inFrame.x * inFrame.x + inFrame.y * inFrame.y);
    var along;
    var rotationY;
    if (Math.abs(cosX) < Math.sin(geometry.ANGLE_EPSILON)) {
      return camera.rotation;
    }

    along = geometry.signOf(inFrame.x) * Math.sqrt(Math.max(0, length * length - offset * offset));
    rotationY = Math.atan(along * cosX / camera.radius);

    return {
      z: geometry.wrapToHalfTurn(camera.rotation.z +
        Math.atan2(inFrame.y, inFrame.x) - Math.atan2(offset, along)),
      y: geometry.nearestHalfTurn(isLeft ? rotationY + Math.PI / 2 : rotationY, camera.rotation.y),
      x: camera.rotation.x
    };
  }

  function grabbedTop(camera, inFrame) {
    var radii = signedLength(inFrame, inFrame.y) / camera.radius;

    return {
      z: geometry.wrapToHalfTurn(camera.rotation.z + topTurn(inFrame)),
      x: geometry.nearestHalfTurn(Math.atan(radii) + Math.PI / 2, camera.rotation.x),
      y: camera.rotation.y
    };
  }

  function rotationAfterGrab(camera, handle, position) {
    var inFrame = geometry.toCameraFrame(position, camera.centerOfVision, camera.rotation.z);
    if (handle === 'top') {
      return grabbedTop(camera, inFrame);
    }

    return grabbedSide(camera, inFrame, handle === 'left');
  }

  // Grab: before and after hold the four handles ({centerOfVision, left, top, right});
  // camera.radius is the focal distance in pixels. Result: { isUnchanged }
  // when nothing moved, { error } for more than one handle, else the new
  // center of vision and rotation, and the rotation axes that changed.
  function grab(camera, before, after) {
    var moved = movedHandles(before, after);
    var handle = moved[0];
    if (moved.length === 0) {
      return { isUnchanged: true };
    }
    if (moved.length > 1) {
      return { error: ERRORS.twoMoved };
    }
    if (handle === 'centerOfVision') {
      return { centerOfVision: after.centerOfVision, rotation: camera.rotation, changedAxes: [] };
    }

    return {
      centerOfVision: camera.centerOfVision,
      rotation: rotationAfterGrab(camera, handle, after[handle]),
      changedAxes: handle === 'top' ? ['z', 'x'] : ['z', 'y']
    };
  }

  return {
    linesCrossing: linesCrossing,
    matchCenterOfVision: matchCenterOfVision,
    matchCamera: matchCamera,
    matchTwoPoints: matchTwoPoints,
    matchOnePoint: matchOnePoint,
    grab: grab
  };
}());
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
    // Left over from older versions (pen-drawn match slots, VP cycles):
    // deleted, never drawn.
    lVP: 'lVP [' + GRID_NAME + ']',
    tVP: 'tVP [' + GRID_NAME + ']',
    rVP: 'rVP [' + GRID_NAME + ']',
    bVP: 'bVP [' + GRID_NAME + ']',
    // Perspective Match guides, by vanishing point count: the count is in
    // the name, so it survives a panel reload.
    guides1: 'guides 1VP [' + GRID_NAME + ']',
    guides2: 'guides 2VP [' + GRID_NAME + ']',
    guides3: 'guides 3VP [' + GRID_NAME + ']',
    // The grid solved from the guides, a path of its own beside them.
    preview: 'preview [' + GRID_NAME + ']'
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

  // The first count sub paths (all without count), each as its list of
  // anchors ({x, y}), or null when the path is missing or shorter.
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
    if (count === undefined) {
      count = subPaths.length;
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

(function (api) {
  var geometry = Gridz.geometry;
  var rays = Gridz.rays;
  var solve = Gridz.solve;
  var photoshop = Gridz.photoshop;
  var PATH_NAMES = photoshop.PATH_NAMES;
  var TARGET_DPI = 72;
  var DRAFT_RAY_COUNT = 16;
  // Rays per vanishing point: even (half of them cover 180°), capped so a
  // dense grid never slows Photoshop down.
  var RAY_COUNT_RANGE = { min: 32, max: 192 };
  var state = {
    rayCount: 64,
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
    var count = 2 * Math.round(Number(rayCount) / 2);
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

  // The grid path: the four handles (center of vision, left, top, right; the panel and
  // Grab read them back), then the top, left and right rays.
  function gridPointLists() {
    var points = vanishingPoints();

    return photoshop.handleLists(points)
      .concat(rays.gridSegments(coreCamera(), state.canvasUnit, state.canvas, state.rayCount));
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
    match: 'Gridz: match',
    guides: 'Gridz: guides'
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

  // While the density is scrubbed: the grid at that density, as a preview
  // step the next one (or the update at release) replaces.
  function draftDensity() {
    if (!photoshop.hasPath(PATH_NAMES.grid)) {
      return;
    }

    photoshop.inHistoryStep(STEPS.preview, construct, STEPS.preview);
  }

  function fetchFromPath() {
    var points = photoshop.readHandles(PATH_NAMES.grid);
    getCanvas();
    refreshCanvasUnit();
    applySolvedCamera(geometry.cameraFromGrid(points, state.canvasUnit, coreCamera()));
    sendCamera();
  }

  // The frame events the panel listens to, by kind. 'history' (undo, redo,
  // a history state clicked) follows the frame when the canvas size changed,
  // else the grid path (an undone redraw brings its values back).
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
    var handles = photoshop.readHandles(PATH_NAMES.grid);
    var solved;
    if (!hasReadableHandles(handles)) {
      return '';
    }

    solved = geometry.cameraFromGrid(handles, state.canvasUnit, coreCamera());
    if (!solved || !solved.centerOfVision || !isFinitePoint(solved.centerOfVision) ||
      !(solved.fovRadians > 0) || cameraKey(solved) === cameraKey(coreCamera())) {
      return '';
    }

    applySolvedCamera(solved);

    return cameraValues().join(',');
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
    if (isSameCanvas(oldCanvas, newCanvas) && kind === 'history') {
      return followGridHistory();
    }
    if (isSameCanvas(oldCanvas, newCanvas) && (kind === 'trim' ||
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

  // Perspective Match: one pair of guide lines per vanishing point, numbered
  // VP 1, VP 2, VP 3 (the left, right and top families). The guides path
  // holds the pairs in that order, so changing the count keeps the first
  // ones. The preview (a draft grid) is a path of its own.
  var MATCH_SIDES_BY_COUNT = { 1: ['left'], 2: ['left', 'right'], 3: ['left', 'right', 'top'] };
  // Where the center of vision is: the orthocentre (3 vanishing points, the
  // only choice there: a set center would over-determine the camera), the
  // canvas midpoint, or manual (1 or 2 points): a one-point sub path after
  // the guide pairs, dragged with them.
  var CENTER_MODES = { orthocenter: true, canvas: true, manual: true };
  // The panel's names for VP 1, VP 2 and VP 3, in messages.
  var VP_NAMES = ['Left', 'Right', 'Vertical'];
  var ERRORS = {
    lost: 'a guide line was lost: reset it',
    parallel: 'its two lines are parallel, they meet nowhere'
  };
  // Guides seeded around the canvas center, as fractions of its short side:
  // each pair's distance from the center, the gap between its two lines,
  // half a line's length, and how near the center a point is seeded below.
  var GUIDE_LAYOUT = { distance: 0.28, gap: 0.08, halfLength: 0.12, nearCenter: 0.4 };
  // A vanishing point farther than this many canvas diagonals cannot be
  // seeded with guides that visibly converge: a default turn is used.
  var SEED_MAX_DIAGONALS = 6;
  var SEED_DEGREES = { y: 45, x: 30 };
  var SEED_FOV_DEGREES = 60;

  // Where two guide lines cross; parallel ones meet nowhere: null.
  function crossingOf(lines) {
    var crossing = solve.linesCrossing(lines[0], lines[1]);

    return crossing.x === undefined || !isFinite(crossing.x) || !isFinite(crossing.y) ?
      null : crossing;
  }

  // The guides path there is, as { name, count }, or null.
  function guidesPath() {
    var count;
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
    var list = lists[2 * MATCH_SIDES_BY_COUNT[count].length];

    return list && list.length === 1 && isFinitePoint(list[0]) ? list[0] : null;
  }

  // The guide lines (two per vanishing point, VP 1 first), where each pair
  // crosses, each pair's state: 'ok', 'lost' (a line is gone or has more
  // points) or 'parallel', and the manual center of vision point (or null).
  function readGuides(guides) {
    var sides = MATCH_SIDES_BY_COUNT[guides.count];
    var lists = allSubPaths(guides.name);
    var points = {};
    var states = [];
    var pair;
    var sideIndex;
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
    var points = source.points;
    var centerOfVision;
    var camera;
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
    var read = readGuides(guides);
    var states = read.states;
    var sideIndex;
    var solved;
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
    var lists = [];
    var lineIndex;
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
    var kept = state.rayCount;
    state.rayCount = rayCount;
    try {
      return gridPointLists().slice(4);
    } finally {
      state.rayCount = kept;
    }
  }

  function drawLines(name, lists) {
    photoshop.removePathIfAny(name);
    photoshop.withPixelUnits(function () {
      photoshop.drawPath(name, lists);
    });
  }

  function guidesSignature(guides) {
    var lists = allSubPaths(guides.name);
    var parts = [guides.count, state.centerMode];
    var listIndex;
    var pointIndex;
    for (listIndex = 0; listIndex < lists.length; listIndex++) {
      for (pointIndex = 0; pointIndex < lists[listIndex].length; pointIndex++) {
        parts.push(Math.round(lists[listIndex][pointIndex].x), Math.round(lists[listIndex][pointIndex].y));
      }
      parts.push('|');
    }

    return parts.join(',');
  }

  function unitVector(vector) {
    var length = Math.sqrt(vector.x * vector.x + vector.y * vector.y);

    return length === 0 ? { x: 1, y: 0 } : { x: vector.x / length, y: vector.y / length };
  }

  function offsetBy(point, direction, length) {
    return { x: point.x + direction.x * length, y: point.y + direction.y * length };
  }

  // A guide line turned around the vanishing point onto the nearest ray of
  // the grid (rayAngles, not one in taken), same distance from the point.
  function onGridRay(line, point, rayAngles, taken, halfLength) {
    var middle = { x: (line[0].x + line[1].x) / 2, y: (line[0].y + line[1].y) / 2 };
    var away = { x: middle.x - point.x, y: middle.y - point.y };
    var distance = Math.sqrt(away.x * away.x + away.y * away.y);
    var rayIndex = rays.nearestAngle(rayAngles, Math.atan2(away.y, away.x), taken);
    var along;
    var through;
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
    var shortSide = Math.min(canvas.width, canvas.height);
    var center = { x: canvas.width / 2, y: canvas.height / 2 };
    var toPoint = { x: point.x - center.x, y: point.y - center.y };
    var isNearCenter = Math.sqrt(toPoint.x * toPoint.x + toPoint.y * toPoint.y) <
      GUIDE_LAYOUT.nearCenter * shortSide;
    var area = isNearCenter ?
      offsetBy(point, { x: 0, y: 1 }, GUIDE_LAYOUT.distance * shortSide) :
      offsetBy(center, unitVector(toPoint), GUIDE_LAYOUT.distance * shortSide);
    var across = unitVector({ x: area.y - point.y, y: point.x - area.x });
    var lines = [];
    var sign;
    var through;
    var along;
    var taken;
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
    var diagonal = Math.sqrt(canvas.width * canvas.width + canvas.height * canvas.height);

    return isFinitePoint(point) &&
      Math.abs(point.x - canvas.width / 2) < SEED_MAX_DIAGONALS * diagonal &&
      Math.abs(point.y - canvas.height / 2) < SEED_MAX_DIAGONALS * diagonal;
  }

  function areSeedable(points, sides, canvas) {
    var sideIndex;
    for (sideIndex = 0; sideIndex < sides.length; sideIndex++) {
      if (!isSeedable(points[sides[sideIndex]], canvas)) {
        return false;
      }
    }

    return true;
  }

  // The camera the grid there was drawn from (the panel's, kept in step
  // with the path, undo included: reading the path back loses precision on
  // far points), or null without a grid.
  function gridCamera() {
    var camera = coreCamera();

    return photoshop.hasPath(PATH_NAMES.grid) && camera.fovRadians > 0 && camera.centerOfVision &&
      isFinitePoint(camera.centerOfVision) ? camera : null;
  }

  // Every point the count uses is finite (a grid draws rays out of it).
  function areFinite(points, sides) {
    var sideIndex;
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
    var camera = gridCamera();
    var points;
    if (camera !== null) {
      points = geometry.vanishingPoints(camera, state.canvasUnit);
      if (count === 1 || areFinite(points, MATCH_SIDES_BY_COUNT[count])) {
        return { camera: camera, isGrid: true };
      }
    }
    camera = coreCamera();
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

  // Seeded guide lines for count vanishing points, VP 1 first.
  function seededLines(count) {
    var sides = MATCH_SIDES_BY_COUNT[count];
    var canvas = photoshop.canvasSize();
    var seed;
    var camera;
    var points;
    var lines = [];
    var sideIndex;
    var point;
    var fan;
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
      fan = seed.isGrid ?
        rays.fanThrough(point, camera, state.canvasUnit, canvas, state.rayCount) : null;
      lines = lines.concat(fan === null ? guidePair(point, canvas, null) :
        guidePair(fan.point, canvas, fan.angles));
    }

    return lines;
  }

  // The guides and the preview (and the pen-drawn slots of older versions).
  function removeMatchPaths() {
    var count;
    photoshop.removePathIfAny(PATH_NAMES.lVP);
    photoshop.removePathIfAny(PATH_NAMES.tVP);
    photoshop.removePathIfAny(PATH_NAMES.rVP);
    photoshop.removePathIfAny(PATH_NAMES.bVP);
    for (count = 1; count <= 3; count++) {
      photoshop.removePathIfAny(PATH_NAMES['guides' + count]);
    }
    photoshop.removePathIfAny(PATH_NAMES.preview);
  }

  // The user's tool is kept for restoreTool, unless it is already Direct
  // Selection (the guides shown again).
  function selectWithDirectSelection(name) {
    var tool = photoshop.currentTool();
    photoshop.selectPath(name);
    if (tool === 'directSelectTool') {
      return;
    }

    state.storedTool = state.storedTool || tool;
    photoshop.selectTool('directSelectTool');
  }

  // The path the user is looking at: the guides, or the preview once drawn.
  function showMatchView() {
    var guides = guidesPath();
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
    var center = state.camera.centerOfVision;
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
  function writeGuides(count, kept, keptCenter) {
    var lines = seededLines(count);
    var center = needsCenterPoint(count) ? seededCenter(keptCenter) : null;
    var lineIndex;
    for (lineIndex = 0; lineIndex < kept.length && lineIndex < lines.length; lineIndex++) {
      if (kept[lineIndex]) {
        lines[lineIndex] = kept[lineIndex];
      }
    }
    photoshop.inHistoryStep(STEPS.guides, function () {
      removeMatchPaths();
      drawLines(PATH_NAMES['guides' + count], segmentLists(lines, center));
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
    var guides = guidesPath();
    var lists = guides === null ? [] : allSubPaths(guides.name);
    var lines = [];
    var listIndex;
    for (listIndex = 0; listIndex < lists.length; listIndex++) {
      lines.push(lists[listIndex].length === 2 ? lists[listIndex] : undefined);
    }

    return lines;
  }

  // The manual center point there is, or null.
  function currentCenter() {
    var guides = guidesPath();

    return guides === null ? null : centerPointIn(allSubPaths(guides.name), guides.count);
  }

  function setCenterMode(mode) {
    if (CENTER_MODES[mode]) {
      state.centerMode = mode;
    }
  }

  // The panel's center of vision choice: Manual adds the point to the
  // guides, another choice removes it (both one "Gridz: guides" step).
  function setMatchCenter(mode) {
    var guides = guidesPath();
    setCenterMode(mode);
    state.guidesSignature = '';
    if (guides !== null && needsCenterPoint(guides.count) !== (currentCenter() !== null)) {
      writeGuides(guides.count, currentLines(), currentCenter());
    }
  }

  // Persp. Match opened, or the count changed: the guides for count
  // vanishing points, shown (the pairs there are kept, missing ones seeded).
  function showGuides(count, centerMode) {
    var guides = guidesPath();
    setCenterMode(centerMode);
    state.matchView = 'guides';
    // Solved again on the next preview: the panel's values may have changed.
    state.guidesSignature = '';
    if (guides === null || guides.count !== count ||
      needsCenterPoint(count) !== (currentCenter() !== null)) {
      writeGuides(count, currentLines(), currentCenter());
      return;
    }

    showMatchView();
  }

  // The reset button of one vanishing point (index 0 for VP 1): its pair
  // seeded again, the others kept.
  function resetGuide(index) {
    var guides = guidesPath();
    var lines = currentLines();
    if (guides === null) {
      return;
    }

    lines[2 * index] = undefined;
    lines[2 * index + 1] = undefined;
    writeGuides(guides.count, lines, currentCenter());
  }

  // Preview button: the preview path shown ('preview') or the guides again
  // ('guides').
  function showMatchPath(view) {
    state.matchView = view === 'preview' ? 'preview' : 'guides';
    showMatchView();
  }

  // Leaving Persp. Match: its paths hidden, kept for next time.
  function hideGuides() {
    var guides = guidesPath();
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
    if (app.documents.length == 0) {
      return;
    }

    removeMatchPaths();
    state.guidesSignature = '';
    state.matchView = 'guides';
  }

  // Tools that only move the guides or the view: while one of them is kept,
  // the history since Persp. Match opened holds Gridz previews and path
  // edits only, and Match folds it all into one step.
  var LIVE_TOOLS = {
    directSelectTool: true,
    pathComponentSelectTool: true,
    penTool: true,
    freeformPenTool: true,
    curvaturePenTool: true,
    addKnotTool: true,
    deleteKnotTool: true,
    convertKnotTool: true,
    handTool: true,
    zoomTool: true,
    rotateTool: true
  };
  var FOLD_DROPPED = 'Another tool was picked: the previews stay in the history';

  // Persp. Match opened (the guides shown): the history from here on folds
  // into Match's one step.
  function liveStart() {
    state.liveMark = app.documents.length == 0 ? null : photoshop.historyMark();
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
  function matchPreview(centerMode) {
    var guides;
    var signature;
    var result;
    var note = '';
    if (app.documents.length == 0) {
      return '';
    }

    setCenterMode(centerMode);
    if (state.liveMark !== null && !LIVE_TOOLS[photoshop.currentTool()]) {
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
    photoshop.inHistoryStep(STEPS.matchPreview, function () {
      drawLines(PATH_NAMES.preview, rayLists(DRAFT_RAY_COUNT));
    }, STEPS.matchPreview);
    showMatchView();

    return matchAnswer(result, note);
  }

  // Match: the grid drawn from the guides, the guides kept (hidden, for
  // later edits) and the preview deleted, in one step. While the fold holds,
  // that step replaces everything since Persp. Match opened (previews and
  // guide drags); else the last preview.
  function perspectiveMatch(centerMode) {
    var guides = guidesPath();
    var mark = state.liveMark;
    var result;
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
    applySolvedCamera(result.solved);
    sendCamera();
    photoshop.inHistoryStep(STEPS.match, function () {
      drawLines(guides.name, segmentLists(result.read.lines,
        needsCenterPoint(guides.count) ? result.read.center : null));
      photoshop.removePathIfAny(PATH_NAMES.preview);
      construct();
    }, STEPS.matchPreview, mark);
    state.guidesSignature = guidesSignature(guides);
    state.matchView = 'guides';
    photoshop.deselectPath(guides.name);

    return matchAnswer(result);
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
  api.draftDensity = draftDensity;
  api.fetchFromPath = fetchFromPath;
  api.frameEventIds = frameEventIds;
  api.reframe = reframe;
  api.perspectiveMatch = perspectiveMatch;
  api.showGuides = showGuides;
  api.setMatchCenter = setMatchCenter;
  api.resetGuide = resetGuide;
  api.showMatchPath = showMatchPath;
  api.hideGuides = hideGuides;
  api.cancelMatch = cancelMatch;
  api.matchPreview = matchPreview;
  api.liveStart = liveStart;
  api.liveStop = liveStop;
  api.grabInit = grabInit;
  api.grab = grab;
  api.gridCheck = gridCheck;
  api.sendDocId = sendDocId;
  api.setResolution = setResolution;
  api.deleteGrid = deleteGrid;
  api.printGrid = printGrid;
  api.hideGrid = hideGrid;
  api.revealGrid = revealGrid;
  api.storeTool = storeTool;
  api.selectTool = photoshop.selectTool;
  api.restoreTool = restoreTool;
  api.forgetTool = forgetTool;

  setResolution();
}(Gridz));
