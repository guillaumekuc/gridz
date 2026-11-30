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

  // The center of vision is where the horizon (left to right point) meets its
  // perpendicular through the top point.
  function centerOfVisionFromAxes(points) {
    var deltaX = points.right.x - points.left.x;
    var horizon = {
      slope: (points.right.y - points.left.y) / deltaX,
      offset: (points.right.x * points.left.y - points.left.x * points.right.y) /
        deltaX
    };
    var verticalSlope = Math.tan(Math.atan(horizon.slope) + Math.PI / 2);
    var verticalOffset = points.top.y - verticalSlope * points.top.x;
    if (geometry.isNearZero(verticalSlope - horizon.slope)) {
      return { error: ERRORS.parallel };
    }

    return {
      slope: horizon.slope,
      x: Math.round((horizon.offset - verticalOffset) / (verticalSlope - horizon.slope)),
      y: Math.round(
        (verticalOffset * horizon.slope - horizon.offset * verticalSlope) /
        (horizon.slope - verticalSlope)
      )
    };
  }

  // Left and right on the same side of the center of vision would make both of them
  // left (or right) points.
  function isBetweenSides(centerOfVision, points) {
    return centerOfVision.x <= Math.max(points.left.x, points.right.x) &&
      centerOfVision.x >= Math.min(points.left.x, points.right.x) &&
      centerOfVision.y <= Math.max(points.left.y, points.right.y) &&
      centerOfVision.y >= Math.min(points.left.y, points.right.y);
  }

  function matchedCamera(points, canvasUnit) {
    var distances = geometry.frameDistances(points, points.rotationZ);
    var radius = Math.sqrt(Math.abs(distances.left * distances.right));
    var safeUnit = geometry.isNearZero(canvasUnit) ? 1 : canvasUnit;

    return {
      canvasUnit: safeUnit,
      centerOfVision: points.centerOfVision,
      fovRadians: 2 * Math.atan(1 / (radius / safeUnit)),
      rotation: {
        x: Math.atan(distances.top / radius) + Math.PI / 2,
        y: Math.atan(distances.left / radius) + Math.PI / 2,
        z: points.rotationZ
      }
    };
  }

  // Perspective Match, first half: the center of vision. points: { left, top, right }.
  function matchCenterOfVision(points) {
    var centerOfVision;
    if (geometry.isNearZero(points.right.x - points.left.x)) {
      return { error: ERRORS.sameX };
    }

    centerOfVision = centerOfVisionFromAxes(points);
    if (centerOfVision.error) {
      return centerOfVision;
    }
    if (!isBetweenSides(centerOfVision, points)) {
      return { error: ERRORS.outside };
    }

    return centerOfVision;
  }

  // Perspective Match, second half: the camera, once the canvas is known.
  function matchCamera(points, centerOfVision, canvasUnit) {
    var withCenterOfVision = {
      centerOfVision: { x: centerOfVision.x, y: centerOfVision.y },
      left: points.left,
      top: points.top,
      right: points.right
    };
    withCenterOfVision.rotationZ = geometry.horizonRotation(withCenterOfVision, centerOfVision.slope);

    return matchedCamera(withCenterOfVision, canvasUnit);
  }

  // Perspective Match with two vanishing points (left and right): a level
  // camera, verticals parallel (rx 0). Two points give the horizon, not where
  // on it the center of vision is: guess is the user's center of vision, and
  // the center of vision is the horizon point nearest it.
  function matchTwoPoints(points, guess, canvasUnit) {
    var along = { x: points.right.x - points.left.x, y: points.right.y - points.left.y };
    var fraction;
    var centerOfVision;
    var rotationZ;
    var distances;
    var radius;
    var safeUnit = geometry.isNearZero(canvasUnit) ? 1 : canvasUnit;
    if (geometry.isNearZero(along.x)) {
      return { error: ERRORS.sameX };
    }

    fraction = ((guess.x - points.left.x) * along.x + (guess.y - points.left.y) * along.y) /
      (along.x * along.x + along.y * along.y);
    if (!(fraction > 0 && fraction < 1)) {
      return { error: ERRORS.outside };
    }

    centerOfVision = {
      x: Math.round(points.left.x + fraction * along.x),
      y: Math.round(points.left.y + fraction * along.y)
    };
    rotationZ = geometry.horizonRotation({ centerOfVision: centerOfVision, right: points.right },
      along.y / along.x);
    distances = {
      left: geometry.toCameraFrame(points.left, centerOfVision, rotationZ).x,
      right: geometry.toCameraFrame(points.right, centerOfVision, rotationZ).x
    };
    radius = Math.sqrt(Math.abs(distances.left * distances.right));
    if (geometry.isNearZero(radius)) {
      return { error: ERRORS.outside };
    }

    return {
      canvasUnit: safeUnit,
      centerOfVision: centerOfVision,
      fovRadians: 2 * Math.atan(safeUnit / radius),
      rotation: { x: 0, y: Math.atan(distances.left / radius) + Math.PI / 2, z: rotationZ }
    };
  }

  // Perspective Match with one vanishing point: one-point perspective, the
  // point is the center of vision (the "left" family converges there, the
  // others stay parallel). Field of view and rz: previous's (the panel's).
  function matchOnePoint(point, previous, canvasUnit) {
    return {
      canvasUnit: geometry.isNearZero(canvasUnit) ? 1 : canvasUnit,
      centerOfVision: { x: Math.round(point.x), y: Math.round(point.y) },
      fovRadians: previous.fovRadians,
      rotation: { x: 0, y: Math.PI / 2, z: previous.rotation.z }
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

  // asin covers ±90°, enough for a side point.
  function sideTurn(inFrame) {
    return Math.asin(inFrame.y / signedLength(inFrame, inFrame.x));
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

  function grabbedSide(camera, inFrame, isLeft) {
    var radii = signedLength(inFrame, inFrame.x) / camera.radius;
    var rotationY = isLeft ? Math.atan(radii) + Math.PI / 2 : Math.atan(radii);

    return {
      z: geometry.wrapToHalfTurn(camera.rotation.z + sideTurn(inFrame)),
      y: geometry.nearestHalfTurn(rotationY, camera.rotation.y),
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
