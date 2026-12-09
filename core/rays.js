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
