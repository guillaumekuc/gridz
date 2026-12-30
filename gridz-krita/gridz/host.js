// Built from core/, gridz-krita/src/ and com.guillaumekuc.gridz/Host/gridz.jsx
// by `npm run build`. Edit those, not this file.
/* eslint-disable */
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
  var rays = Gridz.rays;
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
  var COVERAGE_ANGLE = 2 * HALF_TURN / COVERAGE_STEPS;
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
    var theta = Math.min(HALF_TURN, radialInverse(lens.k, distance / lens.radius));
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

  // The half great circle of the plane at `angle` around the family's axis,
  // from the VP (t = 0) to the anti-VP (t = π).
  function circleAt(family, angle) {
    return { axis: family.axis, across: rays.acrossAt(family, angle) };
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
  // the canvas's farthest corner is cut, not halved: it never shows, since
  // walkCircle stops at the point nearest f.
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

  // The last parameter with a page point between `inside` (has one) and
  // `outside` (has none).
  function lastDefined(trace, inside, outside) {
    var halving;
    var middle;
    for (halving = 0; halving < JUMP_DEPTH; halving++) {
      middle = (inside + outside) / 2;
      if (sampleAt(trace, middle) === null) {
        outside = middle;
      } else {
        inside = middle;
      }
    }

    return inside;
  }

  // Where the page ends between two steps (the rim, or too far), the run goes
  // up to there: near the rim one step can cross the canvas.
  function extendToEdge(trace, inside, outside) {
    var edge = lastDefined(trace, inside, outside);
    if (edge !== inside) {
      extend(trace, sampleAt(trace, edge), JUMP_DEPTH);
    }
  }

  // Goes on from trace.last, the parameter of the step before, to `parameter`.
  function stepTo(trace, parameter) {
    var point = sampleAt(trace, parameter);
    if (point === null) {
      if (trace.wasDefined) {
        extendToEdge(trace, trace.last, parameter);
      }
      cutRun(trace);
    } else {
      if (trace.last !== null && !trace.wasDefined) {
        extendToEdge(trace, parameter, trace.last);
      }
      extend(trace, point, JUMP_DEPTH);
    }
    trace.last = parameter;
    trace.wasDefined = point !== null;
  }

  function isOutOfReach(trace, parameter) {
    var point = sampleAt(trace, parameter);

    return point === null || isFar(point, trace.lens, trace.reach);
  }

  // The circle walked in `count` steps, both ends (VP and anti-VP) included.
  // Its distance from f has one minimum: when that falls between two steps
  // out of the canvas's reach, it is a step too, or the line would be missed.
  function walkCircle(trace, count) {
    var nearest = Math.atan2(trace.circle.across.z, trace.circle.axis.z);
    var step = HALF_TURN / count;
    var sampleIndex;
    trace.last = null;
    trace.wasDefined = false;
    stepTo(trace, 0);
    for (sampleIndex = 1; sampleIndex <= count && !trace.crosses; sampleIndex++) {
      if (nearest > (sampleIndex - 1) * step && nearest < sampleIndex * step &&
        isOutOfReach(trace, (sampleIndex - 1) * step) && isOutOfReach(trace, sampleIndex * step)) {
        stepTo(trace, nearest);
      }
      stepTo(trace, sampleIndex * step);
    }
    cutRun(trace);
  }

  // The circle as runs of page points where it is defined and continuous.
  function sampledRuns(circle, lens, count, farDistance, reach) {
    var trace = { circle: circle, lens: lens, farDistance: farDistance, reach: reach, runs: [], run: [] };
    walkCircle(trace, count);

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
    walkCircle(trace, count);

    return trace.crosses;
  }

  // Which of COVERAGE_STEPS plane angles around the axis have a circle that
  // crosses the canvas: { steps (a boolean each), count }.
  function coverageOf(family, lens, canvas) {
    var coverage = { steps: [], count: 0 };
    var stepIndex;
    for (stepIndex = 0; stepIndex < COVERAGE_STEPS; stepIndex++) {
      coverage.steps.push(crossesCanvas(circleAt(family, stepIndex * COVERAGE_ANGLE), lens,
        canvas, COVERAGE_SAMPLES));
      coverage.count += coverage.steps[stepIndex] ? 1 : 0;
    }

    return coverage;
  }

  // The canvas center and corners as camera frame directions; one past the
  // sphere's edge counts as on it.
  function canvasDirections(lens, canvas) {
    var points = rays.centerAndCorners(canvas);
    var directions = [];
    var pointIndex;
    var direction;
    var flat;
    for (pointIndex = 0; pointIndex < points.length; pointIndex++) {
      direction = unproject(points[pointIndex], lens);
      flat = turned(direction, -lens.rotationZ);
      directions.push({ x: flat.x, y: flat.y, z: direction.z });
    }

    return directions;
  }

  function hasPoleOnCanvas(axis, lens, canvas) {
    var ahead = project(axis, lens);
    var behind = project(blend(axis, -1, axis, 0), lens);

    return (ahead !== null && rays.isOnCanvas(ahead, canvas)) ||
      (behind !== null && rays.isOnCanvas(behind, canvas));
  }

  // The angle around the axis the canvas sees, as rays.js measures it (its
  // corners), so the step stays the same when the grid starts to curve; more
  // when the coverage, less its own rounding, says so (a wide view).
  function extentOf(family, lens, canvas, seen) {
    if (hasPoleOnCanvas(family.axis, lens, canvas)) {
      return HALF_TURN;
    }

    return Math.min(HALF_TURN,
      Math.max(seen.span.end - seen.span.start, (seen.coverage.count - 2) * COVERAGE_ANGLE));
  }

  function isCovered(angle, seen) {
    var stepIndex = Math.floor(angle / COVERAGE_ANGLE);
    var pastStart = angle - seen.span.start;
    pastStart -= 2 * HALF_TURN * Math.floor(pastStart / (2 * HALF_TURN));

    return seen.coverage.steps[stepIndex % COVERAGE_STEPS] ||
      seen.coverage.steps[(stepIndex + 1) % COVERAGE_STEPS] ||
      pastStart <= seen.span.end - seen.span.start;
  }

  // The straight grid's planes (rays.js), each as its two half circles:
  // equal turns around the axis, the lines joining two VPs among them.
  function planeAngles(family, lens, canvas, rayCount) {
    var seen = {
      coverage: coverageOf(family, lens, canvas),
      span: rays.spanOf(family, canvasDirections(lens, canvas))
    };
    var quarter = rays.quarterSteps(extentOf(family, lens, canvas, seen), rayCount);
    var angles = [];
    var stepIndex;
    var angle;
    for (stepIndex = 0; stepIndex < 4 * quarter; stepIndex++) {
      angle = stepIndex * QUARTER_TURN / quarter;
      if (!rays.isDrawnByAnother(stepIndex, quarter) && isCovered(angle, seen)) {
        angles.push(angle);
      }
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

  function familyCurves(family, lens, canvas, rayCount) {
    var angles = planeAngles(family, lens, canvas, rayCount);
    var farDistance = farDistanceFor(canvas);
    var reach = reachFor(lens, canvas);
    var curves = [];
    var angleIndex;
    var runs;
    var runIndex;
    for (angleIndex = 0; angleIndex < angles.length; angleIndex++) {
      runs = sampledRuns(circleAt(family, angles[angleIndex]), lens, LINE_SAMPLES, farDistance, reach);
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
    var families = rays.familiesOf(geometry.axisDirections(camera.rotation));
    var parts = familyCurves(families[0], lens, canvas, rayCount)
      .concat(familyCurves(families[1], lens, canvas, rayCount))
      .concat(familyCurves(families[2], lens, canvas, rayCount));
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

// The two ExtendScript globals the CEP facade (Host/gridz.jsx) reads besides
// its adapter: `app` (is a document open, its id) and `alert`, both answered
// by Krita's side (gridz/native.py).
/* exported app, alert */
var app = {
  get documents() {
    return { length: kritaNative.hasDocument() ? 1 : 0 };
  },
  get activeDocument() {
    return { id: kritaNative.documentId() };
  }
};

function alert(message) {
  kritaNative.alert(String(message));
}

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
  // through rays.gridSegments: both noted on the way, so the
  // curved grid is drawn from the exact camera, canvas and ray count.
  (function noteFacadeDrawing() {
    var vanishingPoints = geometry.vanishingPoints;
    var gridSegments = Gridz.rays.gridSegments;
    geometry.vanishingPoints = function (camera, canvasUnit) {
      state.handlesFrom = { camera: camera, canvasUnit: canvasUnit };

      return vanishingPoints(camera, canvasUnit);
    };
    Gridz.rays.gridSegments = function (camera, canvasUnit, canvas, rayCount) {
      state.rays = { canvas: canvas, rayCount: rayCount };

      return gridSegments(camera, canvasUnit, canvas, rayCount);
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
  krita.gridLens = gridLens;
  api.receiveVars = receiveVars;
  api.perspectiveMatch = perspectiveMatch;
  api.reframe = reframe;
  api.setCurvature = setCurvaturePercent;
}(Gridz));

// Printed grids' names in Krita, over the CEP facade's: layers
// "Grid #N [rx, ry, rz]" in groups "Gridz [cvx, cvy, fov, axis, curvature]",
// the field of view and the curvature (0-100 %) as the panel shows them.
// The facade names the group "Perspective [cvx, cvy, fov, axis]" with the
// straight grid's field of view (src/curved.js): turned into Krita's here.
// Groups printed before keep the facade's name, and still follow the frame.
/* global Gridz */
(function () {
  var geometry = Gridz.geometry;
  var curves = Gridz.curves;
  var krita = Gridz.krita;
  var PERCENT = 100;
  var FACADE_GROUP = /^Perspective \[(-?\d+), (-?\d+), (\d+), ([hvk])\]$/;
  var PRINTED_GROUP = /^Gridz \[(-?\d+), (-?\d+), (\d+), ([hvk]), (\d+)\]$/;
  var EVERY_COMMA = /,/g;
  var adapter = { printGrid: krita.printGrid, renameGroups: krita.renameGroups };
  // The printed group the facade is renaming, and its new name.
  var renaming = null;

  function groupName(centered, fovDegrees, axis, curveK) {
    return 'Gridz [' + [
      Math.round(centered.x), Math.round(centered.y), Math.round(fovDegrees), axis,
      Math.round((1 - curveK) * PERCENT)
    ].join(', ') + ']';
  }

  function curvedFovDegrees(radius, canvas, axis, curveK) {
    return geometry.toDegrees(curves.fovFor(radius, geometry.canvasUnitFor(canvas, axis), curveK));
  }

  // The printed grid is the drawn one: its lens has the curvature (none: 0 %).
  function printGrid(rotationLabel, facadeName) {
    var parts = FACADE_GROUP.exec(facadeName);
    var lens = krita.gridLens();
    var fovDegrees = lens === null ? Number(parts[3]) :
      curvedFovDegrees(lens.radius, krita.canvasSize(), parts[4], lens.k);
    var centered = { x: Number(parts[1]), y: Number(parts[2]) };

    adapter.printGrid(rotationLabel.replace(EVERY_COMMA, ', '),
      groupName(centered, fovDegrees, parts[4], lens === null ? 1 : lens.k));
  }

  // The facade moves a group's camera through geometry.reframedPerspective:
  // a printed group's goes in with the straight field of view of the same
  // focal distance, unrounded, and its new name is noted on the way out.
  (function noteFacadeRenaming() {
    var reframedPerspective = geometry.reframedPerspective;
    geometry.reframedPerspective = function (perspective, change, oldCanvas, newCanvas) {
      var axis = perspective.axis;
      var oldUnit;
      var moved;
      var radius;
      if (renaming === null) {
        return reframedPerspective(perspective, change, oldCanvas, newCanvas);
      }

      oldUnit = geometry.canvasUnitFor(oldCanvas, axis);
      radius = curves.radiusFor(perspective.fovRadians, oldUnit, renaming.curveK);
      moved = reframedPerspective({
        centerOfVision: perspective.centerOfVision,
        fovRadians: curves.fovFor(radius, oldUnit, 1),
        axis: axis
      }, change, oldCanvas, newCanvas);
      radius = geometry.radiusFor(moved.fovRadians, geometry.canvasUnitFor(newCanvas, axis));
      renaming.name = groupName(geometry.centeredFromPixels(moved.centerOfVision, newCanvas),
        curvedFovDegrees(radius, newCanvas, axis, renaming.curveK), axis, renaming.curveK);

      return moved;
    };
  }());

  function renameGroups(rename) {
    adapter.renameGroups(function (name) {
      var parts = PRINTED_GROUP.exec(name);
      var newName;
      if (!parts) {
        return rename(name);
      }

      renaming = { curveK: 1 - Number(parts[5]) / PERCENT, name: undefined };
      try {
        rename('Perspective [' + parts.slice(1, 5).join(', ') + ']');
        newName = renaming.name;
      } finally {
        renaming = null;
      }

      return newName;
    });
  }

  krita.printGrid = printGrid;
  krita.renameGroups = renameGroups;
}());

// The Persp. Match preview in Krita, over the CEP facade: drawn with the
// panel's Subdivisions, the grid Validate will give. The facade previews with
// few rays because Photoshop's paths are slow; Krita's are pixels.
/* global Gridz */
(function (api) {
  var rays = Gridz.rays;
  var facade = {
    setRayCount: api.setRayCount,
    matchPreview: api.matchPreview,
    gridSegments: rays.gridSegments
  };
  // The panel's count (bounded and even there), null until it sends one.
  var chosenCount = null;
  var isPreviewing = false;

  function setRayCount(rayCount) {
    chosenCount = isFinite(Number(rayCount)) ? Number(rayCount) : chosenCount;
    facade.setRayCount(rayCount);
  }

  function gridSegments(camera, canvasUnit, canvas, rayCount) {
    var count = isPreviewing && chosenCount !== null ? chosenCount : rayCount;

    return facade.gridSegments(camera, canvasUnit, canvas, count);
  }

  function matchPreview(centerMode) {
    isPreviewing = true;
    try {
      return facade.matchPreview(centerMode);
    } finally {
      isPreviewing = false;
    }
  }

  rays.gridSegments = gridSegments;
  api.setRayCount = setRayCount;
  api.matchPreview = matchPreview;
}(Gridz));
