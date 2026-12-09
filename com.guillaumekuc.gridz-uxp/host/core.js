// Built from core/ by `npm run build`. Edit core/, not this file.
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

// Grid lines as segments across the canvas: rays fanning out of a vanishing
// point, or parallel lines when the point is at infinity. Two Strategy
// objects with one call, segments(canvas, rayCount), picked per vanishing
// point by Gridz.rays.forPoint. No Photoshop calls, ES3 only.
/* exported Gridz */
var Gridz = Gridz || /** @type {typeof Gridz} */ ({});

Gridz.rays = (function () {
  var geometry = Gridz.geometry;
  var NEAR_ZERO_TANGENT = 0.0001;

  function isWithin(value, maximum) {
    return value !== undefined && value >= 0 && value <= maximum;
  }

  function hasTopCrossing(crossings, canvas) {
    return isWithin(crossings.top.x, canvas.width);
  }

  function hasRightCrossing(crossings, canvas) {
    return isWithin(crossings.right.y, canvas.height);
  }

  function hasBottomCrossing(crossings, canvas) {
    return isWithin(crossings.bottom.x, canvas.width);
  }

  function hasLeftCrossing(crossings, canvas) {
    return isWithin(crossings.left.y, canvas.height);
  }

  // First border the line crosses on the canvas, going top, right, bottom,
  // left; the second goes the other way round so it never finds the same one.
  function firstCrossing(crossings, canvas) {
    if (hasTopCrossing(crossings, canvas)) {
      return crossings.top;
    }
    if (hasRightCrossing(crossings, canvas)) {
      return crossings.right;
    }
    if (hasBottomCrossing(crossings, canvas)) {
      return crossings.bottom;
    }
    if (hasLeftCrossing(crossings, canvas)) {
      return crossings.left;
    }

    return null;
  }

  function secondCrossing(crossings, canvas) {
    if (hasLeftCrossing(crossings, canvas)) {
      return crossings.left;
    }
    if (hasBottomCrossing(crossings, canvas)) {
      return crossings.bottom;
    }
    if (hasRightCrossing(crossings, canvas)) {
      return crossings.right;
    }
    if (hasTopCrossing(crossings, canvas)) {
      return crossings.top;
    }

    return null;
  }

  // The part of a line inside the canvas, as [[x, y], [x, y]], or null when
  // the line misses it.
  function clipToCanvas(crossings, canvas) {
    var start = firstCrossing(crossings, canvas);
    var end = secondCrossing(crossings, canvas);
    if (start === null || end === null) {
      return null;
    }

    return [[start.x, start.y], [end.x, end.y]];
  }

  // Where the line through `point` with tangent `tangent` meets each border
  // line (lines, not segments). Horizontal or vertical: no top or bottom x.
  function pointCrossings(point, tangent, canvas) {
    var isAxisAligned = Math.abs(tangent) < NEAR_ZERO_TANGENT ||
      !isFinite(tangent);

    return {
      left: { x: 0, y: point.y - point.x * tangent },
      top: {
        x: isAxisAligned ? undefined : point.x - (point.y / tangent),
        y: 0
      },
      right: { x: canvas.width, y: point.y + (canvas.width - point.x) * tangent },
      bottom: {
        x: isAxisAligned ? undefined : point.x + (canvas.height - point.y) / tangent,
        y: canvas.height
      }
    };
  }

  function lineCrossings(slope, offset, canvas) {
    var isFlat = geometry.isNearZero(slope);

    return {
      left: { x: 0, y: offset },
      top: { x: isFlat ? undefined : -offset / slope, y: 0 },
      right: { x: canvas.width, y: slope * canvas.width + offset },
      bottom: {
        x: isFlat ? undefined : (canvas.height - offset) / slope,
        y: canvas.height
      }
    };
  }

  function halfRayCount(rayCount) {
    var count = rayCount / 2;
    if (count === 0 || isNaN(count)) {
      return 1;
    }

    return count;
  }

  function pushClipped(segments, segment) {
    if (segment !== null) {
      segments.push(segment);
    }
  }

  // Angle from `point` to a canvas corner, kept within ±90°.
  function cornerAngle(point, corner) {
    var deltaY = point.y - corner.y;
    if (geometry.isNearZero(point.x - corner.x)) {
      return deltaY >= 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    return Math.atan(deltaY / (point.x - corner.x));
  }

  // The angles from the point to the four corners; straight above or below
  // the canvas, two of them need half a turn to stay on one side.
  function cornerAngles(point, canvas) {
    var angles = {
      topLeft: cornerAngle(point, { x: 0, y: 0 }),
      topRight: cornerAngle(point, { x: canvas.width, y: 0 }),
      bottomLeft: cornerAngle(point, { x: 0, y: canvas.height }),
      bottomRight: cornerAngle(point, { x: canvas.width, y: canvas.height })
    };
    var isAboveOrBelow = point.x > 0 && point.x < canvas.width;
    if (isAboveOrBelow && point.y < 0) {
      angles.topLeft += Math.PI;
      angles.bottomLeft += Math.PI;
    }
    if (isAboveOrBelow && point.y > canvas.height) {
      angles.topRight += Math.PI;
      angles.bottomRight += Math.PI;
    }

    return angles;
  }

  function cornerRange(angles) {
    return {
      minimum: Math.min(angles.topLeft, angles.topRight, angles.bottomLeft, angles.bottomRight),
      maximum: Math.max(angles.topLeft, angles.topRight, angles.bottomLeft, angles.bottomRight)
    };
  }

  function isInside(point, canvas) {
    return point.x >= 0 && point.x <= canvas.width &&
      point.y >= 0 && point.y <= canvas.height;
  }

  // Inside the canvas, rays go every way: each is a full line, so 180° is
  // enough and the ray at 180° (the one at 0° again) is skipped. Outside,
  // only the angles that reach the canvas, with as many rays.
  function fanFor(point, canvas, rayCount) {
    var count = halfRayCount(rayCount);
    var range;
    if (isInside(point, canvas)) {
      return { startDegrees: 0, stepDegrees: 180 / count, lastIndex: count - 1 };
    }

    range = cornerRange(cornerAngles(point, canvas));

    return {
      startDegrees: geometry.toDegrees(range.minimum),
      stepDegrees: geometry.toDegrees(range.maximum - range.minimum) / count,
      lastIndex: count
    };
  }

  function fromPoint(point) {
    function segments(canvas, rayCount) {
      var fan = fanFor(point, canvas, rayCount);
      var result = [];
      var rayIndex;
      var angle;
      for (rayIndex = 0; rayIndex <= fan.lastIndex; rayIndex++) {
        angle = geometry.toRadians(fan.startDegrees + rayIndex * fan.stepDegrees);
        pushClipped(result, clipToCanvas(
          pointCrossings(point, Math.tan(angle), canvas),
          canvas
        ));
      }

      return result;
    }

    return { segments: segments };
  }

  function verticalLines(canvas, count) {
    var result = [];
    var lineIndex;
    var offset;
    for (lineIndex = 0; lineIndex <= count; lineIndex++) {
      offset = lineIndex * canvas.width / count;
      result.push([[offset, 0], [offset, canvas.height]]);
    }

    return result;
  }

  // Parallel lines share the slope; their offsets run from the line through
  // one canvas corner to the line through the opposite one.
  function offsetRange(slope, canvas) {
    if (slope >= 0) {
      return { minimum: -slope * canvas.width, maximum: canvas.height };
    }

    return { minimum: 0, maximum: canvas.height - slope * canvas.width };
  }

  function slantedLines(slope, canvas, count) {
    var range = offsetRange(slope, canvas);
    var step = (range.maximum - range.minimum) / count;
    var result = [];
    var lineIndex;
    for (lineIndex = 0; lineIndex <= count; lineIndex++) {
      pushClipped(result, clipToCanvas(
        lineCrossings(slope, lineIndex * step + range.minimum, canvas),
        canvas
      ));
    }

    return result;
  }

  // Lines at `angle` (radians). The angle is rz + 90° for the top point, so
  // ±90° or 270°: vertical is tested on the cosine, not the angle.
  function parallel(angle) {
    function segments(canvas, rayCount) {
      var count = halfRayCount(rayCount);
      if (Math.abs(Math.cos(angle)) < Math.sin(geometry.ANGLE_EPSILON)) {
        return verticalLines(canvas, count);
      }

      return slantedLines(Math.tan(angle), canvas, count);
    }

    return { segments: segments };
  }

  // The angles (radians) of the rays fromPoint draws out of `point`, each a
  // line through it: the ones a guide can lie on.
  function fanAngles(point, canvas, rayCount) {
    var fan = fanFor(point, canvas, rayCount);
    var angles = [];
    var rayIndex;
    for (rayIndex = 0; rayIndex <= fan.lastIndex; rayIndex++) {
      angles.push(geometry.toRadians(fan.startDegrees + rayIndex * fan.stepDegrees));
    }

    return angles;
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

  // Strategy choice: a vanishing point at infinity (isAtInfinity) draws
  // parallel lines at `direction`, any other fans out of `point`.
  function forPoint(point, isAtInfinity, direction) {
    if (isAtInfinity) {
      return parallel(direction);
    }

    return fromPoint(point);
  }

  return {
    fromPoint: fromPoint,
    parallel: parallel,
    forPoint: forPoint,
    fanAngles: fanAngles,
    nearestAngle: nearestAngle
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
module.exports = Gridz;
