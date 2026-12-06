// Printed grids sit in groups named after their camera: "Perspective [cvx,
// cvy, fov, axis]", the center of vision (px) written as centered %, like
// the panel shows it. When the document's frame changes, the names follow.
// geometry: core geometry; photoshop: createPhotoshop(...).

// A group's name: centered x and y, field of vision in degrees, its axis.
const PERSPECTIVE_GROUP = /^Perspective \[(-?\d+), (-?\d+), (\d+), ([hvk])\]$/;

function createPerspectiveGroups(geometry, photoshop) {
  function name(centerOfVision, fovDegrees, axis, canvas) {
    const centered = geometry.centeredFromPixels(centerOfVision, canvas);

    return 'Perspective [' + Math.round(centered.x) + ', ' + Math.round(centered.y) + ', ' +
      Math.round(fovDegrees) + ', ' + axis + ']';
  }

  // Every such group renamed after the frame change (geometry.frameChange).
  function rename(change, oldCanvas, newCanvas) {
    photoshop.renameGroups((groupName) => {
      const match = PERSPECTIVE_GROUP.exec(groupName);
      if (!match) {
        return undefined;
      }

      const centered = { x: parseInt(match[1], 10), y: parseInt(match[2], 10) };
      const moved = geometry.reframedPerspective({
        centerOfVision: geometry.pixelsFromCentered(centered, oldCanvas),
        fovRadians: geometry.toRadians(parseInt(match[3], 10)),
        axis: match[4],
      }, change, oldCanvas, newCanvas);

      return name(moved.centerOfVision, geometry.toDegrees(moved.fovRadians), moved.axis, newCanvas);
    });
  }

  return { name, rename };
}

module.exports = { createPerspectiveGroups };
