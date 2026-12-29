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
