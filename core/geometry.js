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

  // Signed distances from the center of vision along the horizon (left, right) and the
  // vertical (top), in radii.
  function leftDistance(rotationY) {
    if (isAngle(rotationY, 0)) {
      return -Infinity;
    }
    if (isHalfTurn(rotationY)) {
      return Infinity;
    }

    return Math.tan(rotationY - Math.PI / 2);
  }

  function topDistance(rotationX) {
    if (isAngle(rotationX, 0)) {
      return -Infinity;
    }
    if (isHalfTurn(rotationX)) {
      return Infinity;
    }

    return Math.tan(rotationX - Math.PI / 2);
  }

  function rightDistance(rotationY) {
    if (isAngle(rotationY, Math.PI / 2)) {
      return Infinity;
    }
    if (isAngle(rotationY, -Math.PI / 2)) {
      return -Infinity;
    }

    return Math.tan(rotationY);
  }

  // A vanishing point at the center of vision (distance 0 × infinite radius) is NaN.
  function roundedOrCenterOfVision(value, centerOfVisionValue) {
    var rounded = Math.round(value);
    if (isNaN(rounded)) {
      return centerOfVisionValue;
    }

    return rounded;
  }

  function alongHorizon(centerOfVision, distance, frame) {
    return {
      x: roundedOrCenterOfVision(
        centerOfVision.x + distance * Math.cos(frame.rotationZ) * frame.radius,
        centerOfVision.x
      ),
      y: roundedOrCenterOfVision(
        centerOfVision.y + distance * Math.sin(frame.rotationZ) * frame.radius,
        centerOfVision.y
      )
    };
  }

  function alongVertical(centerOfVision, distance, frame) {
    return {
      x: roundedOrCenterOfVision(
        centerOfVision.x - distance * Math.sin(frame.rotationZ) * frame.radius,
        centerOfVision.x
      ),
      y: roundedOrCenterOfVision(
        centerOfVision.y + distance * Math.cos(frame.rotationZ) * frame.radius,
        centerOfVision.y
      )
    };
  }

  // camera: { centerOfVision: {x, y}, fovRadians, rotation: {x, y, z} } in radians.
  function vanishingPoints(camera, canvasUnit) {
    var frame = {
      radius: radiusFor(camera.fovRadians, canvasUnit),
      rotationZ: camera.rotation.z
    };
    var centerOfVision = camera.centerOfVision;

    return {
      radius: frame.radius,
      centerOfVision: { x: centerOfVision.x, y: centerOfVision.y },
      left: alongHorizon(centerOfVision, leftDistance(camera.rotation.y), frame),
      top: alongVertical(centerOfVision, topDistance(camera.rotation.x), frame),
      right: alongHorizon(centerOfVision, rightDistance(camera.rotation.y), frame)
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

  // Distances of the three vanishing points to the center of vision, in pixels, in the
  // camera's frame.
  function frameDistances(points, rotationZ) {
    return {
      left: toCameraFrame(points.left, points.centerOfVision, rotationZ).x,
      top: toCameraFrame(points.top, points.centerOfVision, rotationZ).y,
      right: toCameraFrame(points.right, points.centerOfVision, rotationZ).x
    };
  }

  function rotationYFrom(distances, radius) {
    var rotationY = Math.atan(distances.left / radius) + Math.PI / 2;
    if (isNaN(rotationY)) {
      return Math.atan(distances.right / radius);
    }

    return rotationY;
  }

  // The camera back from the points of a drawn grid. previous: the camera the
  // grid was drawn with (field of view when one point is at infinity, rx).
  function cameraFromGrid(points, canvasUnit, previous) {
    var slope = (points.right.y - points.left.y) /
      (points.right.x - points.left.x) || 0;
    var rotationZ = horizonRotation(points, slope);
    var distances = frameDistances(points, rotationZ);
    var radius = Math.sqrt(Math.abs(distances.left * distances.right)) ||
      (canvasUnit / Math.tan(previous.fovRadians / 2)) || canvasUnit;
    var safeUnit = isNearZero(canvasUnit) ? 1 : canvasUnit;

    return {
      canvasUnit: safeUnit,
      centerOfVision: { x: points.centerOfVision.x, y: points.centerOfVision.y },
      fovRadians: 2 * Math.atan(1 / (radius / safeUnit)),
      rotation: {
        x: nearestHalfTurn(
          Math.atan(distances.top / radius) + Math.PI / 2,
          previous.rotation.x || 0
        ),
        y: rotationYFrom(distances, radius),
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
    horizonRotation: horizonRotation,
    frameDistances: frameDistances,
    cameraFromGrid: cameraFromGrid,
    frameChange: frameChange,
    reframedPerspective: reframedPerspective
  };
}());
