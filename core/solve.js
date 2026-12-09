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
