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

  // The focus is where the horizon (left to right point) meets its
  // perpendicular through the top point.
  function focusFromAxes(points) {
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

  // Left and right on the same side of the focus would make both of them
  // left (or right) points.
  function isBetweenSides(focus, points) {
    return focus.x <= Math.max(points.left.x, points.right.x) &&
      focus.x >= Math.min(points.left.x, points.right.x) &&
      focus.y <= Math.max(points.left.y, points.right.y) &&
      focus.y >= Math.min(points.left.y, points.right.y);
  }

  function matchedCamera(points, canvasUnit) {
    var distances = geometry.frameDistances(points, points.rotationZ);
    var radius = Math.sqrt(Math.abs(distances.left * distances.right));
    var safeUnit = geometry.isNearZero(canvasUnit) ? 1 : canvasUnit;

    return {
      canvasUnit: safeUnit,
      focus: points.focus,
      fovRadians: 2 * Math.atan(1 / (radius / safeUnit)),
      rotation: {
        x: Math.atan(distances.top / radius) + Math.PI / 2,
        y: Math.atan(distances.left / radius) + Math.PI / 2,
        z: points.rotationZ
      }
    };
  }

  // Perspective Match, first half: the focus. points: { left, top, right }.
  function matchFocus(points) {
    var focus;
    if (geometry.isNearZero(points.right.x - points.left.x)) {
      return { error: ERRORS.sameX };
    }

    focus = focusFromAxes(points);
    if (focus.error) {
      return focus;
    }
    if (!isBetweenSides(focus, points)) {
      return { error: ERRORS.outside };
    }

    return focus;
  }

  // Perspective Match, second half: the camera, once the canvas is known.
  function matchCamera(points, focus, canvasUnit) {
    var withFocus = {
      focus: { x: focus.x, y: focus.y },
      left: points.left,
      top: points.top,
      right: points.right
    };
    withFocus.rotationZ = geometry.horizonRotation(withFocus, focus.slope);

    return matchedCamera(withFocus, canvasUnit);
  }

  function hasMoved(before, after) {
    return after.x !== before.x || after.y !== before.y;
  }

  function movedHandles(before, after) {
    var names = ['focus', 'left', 'top', 'right'];
    var moved = [];
    var nameIndex;
    for (nameIndex = 0; nameIndex < names.length; nameIndex++) {
      if (hasMoved(before[names[nameIndex]], after[names[nameIndex]])) {
        moved.push(names[nameIndex]);
      }
    }

    return moved;
  }

  // Distance to the focus along the handle's own axis (x for the sides, y for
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
    var inFrame = geometry.toCameraFrame(position, camera.focus, camera.rotation.z);
    if (handle === 'top') {
      return grabbedTop(camera, inFrame);
    }

    return grabbedSide(camera, inFrame, handle === 'left');
  }

  // Grab: before and after hold the four handles ({focus, left, top, right});
  // camera.radius is the focal distance in pixels. Result: { isUnchanged }
  // when nothing moved, { error } for more than one handle, else the new
  // focus and rotation, and the rotation axes that changed.
  function grab(camera, before, after) {
    var moved = movedHandles(before, after);
    var handle = moved[0];
    if (moved.length === 0) {
      return { isUnchanged: true };
    }
    if (moved.length > 1) {
      return { error: ERRORS.twoMoved };
    }
    if (handle === 'focus') {
      return { focus: after.focus, rotation: camera.rotation, changedAxes: [] };
    }

    return {
      focus: camera.focus,
      rotation: rotationAfterGrab(camera, handle, after[handle]),
      changedAxes: handle === 'top' ? ['z', 'x'] : ['z', 'y']
    };
  }

  return {
    linesCrossing: linesCrossing,
    matchFocus: matchFocus,
    matchCamera: matchCamera,
    grab: grab
  };
}());
