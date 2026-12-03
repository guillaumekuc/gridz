// Curved grids in Photoshop (docs/05): how gridz.js draws one and reads one
// back. The path holds the four handles where the axes land with g, then a
// lens sub path (k and the field of view, photoshop.lensList), then the
// curves as Béziers (core curves.js). A path without a lens is a straight
// grid, read as before.
// core: { geometry, curves }; photoshop: createPhotoshop(...).

// Each Bézier as this many lines in the image layer.
const CURVE_FLATTEN_STEPS = 8;

function createCurvedGrid(core, photoshop) {
  const { geometry, curves } = core;
  const PATH_NAMES = photoshop.PATH_NAMES;

  // Draws the grid path; returns the curves as polylines for the image layer.
  function drawPath(camera, canvasUnit, curveK, canvas, rayCount) {
    const points = curves.vanishingPoints(camera, canvasUnit, curveK);
    const curveLists = curves.curveLists(camera, canvasUnit, curveK, canvas, rayCount);
    photoshop.drawPath(PATH_NAMES.grid, photoshop.handleLists(points)
      .concat([photoshop.lensList(camera.centerOfVision, curveK, camera.fovRadians)])
      .concat(curveLists));

    return curves.flatten(curveLists, CURVE_FLATTEN_STEPS);
  }

  // { camera, curveK } of the grid path, or null when it cannot be read. A
  // curved grid is read as the straight grid of the same directions (focal
  // distance one canvas unit) for its rotations; its field of view is the
  // lens's, or the one `radius` (its focal distance when drawn, given when
  // the canvas changed since) gives on this canvas.
  function cameraFromPath(handles, previous, canvasUnit, radius) {
    const lens = photoshop.readLens(PATH_NAMES.grid);
    if (lens === null) {
      return { camera: geometry.cameraFromGrid(handles, canvasUnit, previous), curveK: 1 };
    }

    const straight = curves.straightHandles(handles, {
      k: lens.k,
      radius: radius || curves.radiusFor(lens.fovRadians, canvasUnit, lens.k),
      centerOfVision: handles.centerOfVision,
      rotationZ: 0,
    }, canvasUnit);
    if (straight === null) {
      return null;
    }

    const camera = geometry.cameraFromGrid(straight, canvasUnit, previous);
    camera.fovRadians = radius ? curves.fovFor(radius, canvasUnit, lens.k) : lens.fovRadians;

    return { camera, curveK: lens.k };
  }

  return { drawPath, cameraFromPath };
}

module.exports = { createCurvedGrid };
