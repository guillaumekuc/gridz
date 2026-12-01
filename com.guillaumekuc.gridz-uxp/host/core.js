// Built from core/ by `npm run build`. Edit core/, not this file.
/* eslint-disable */
// Gridz geometry: the camera (center of vision, field of view, three rotations) and its
// three vanishing points, both ways. No Photoshop calls and ES3 only, so the
// same file runs in ExtendScript, in Node (tests) and in later hosts.
// Maths: docs/ in the repo.
/* exported Gridz */
var Gridz = Gridz || {};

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
    return ((value > 0) - (value < 0)) || +value;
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
  function centeredFromPixels(point, canvas) {
    var halfWidth = canvas.width / 2;
    var halfHeight = canvas.height / 2;

    return {
      x: halfWidth ? (point.x - halfWidth) / halfWidth * 100 : 0,
      y: halfHeight ? (halfHeight - point.y) / halfHeight * 100 : 0
    };
  }

  function pixelsFromCentered(point, canvas) {
    var halfWidth = canvas.width / 2;
    var halfHeight = canvas.height / 2;

    return {
      x: halfWidth + point.x / 100 * halfWidth,
      y: halfHeight - point.y / 100 * halfHeight
    };
  }

  // Half the canvas along the axis the field of view is measured on.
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
  function cameraFromGrid(points, canvasUnit, previous) {
    var previousRotation = previous.rotation || {};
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
var Gridz = Gridz || {};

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

// The camera from what the user drew: three vanishing points (Perspective
// Match) or one moved handle (Grab). No Photoshop calls, ES3 only. Failures
// come back as { error: message } for the host to show.
/* exported Gridz */
var Gridz = Gridz || {};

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
