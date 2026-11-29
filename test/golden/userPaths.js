// What the user does with the pen tool: move a Grab handle, or draw the
// vanishing points (or pairs of lines through them) for Perspective Match;
// and a crop, which moves the paths with the document.
const GRID_PATH = 'Gridz';
const GRAB_PATH = 'grab [Gridz]';
const MATCH_PATHS = {
  left: 'lVP [Gridz]',
  top: 'tVP [Gridz]',
  right: 'rVP [Gridz]',
};
const HANDLE_ORDER = ['centerOfVision', 'left', 'top', 'right'];

function handlePoint(pathItem, handle) {
  return pathItem.subPathItems[HANDLE_ORDER.indexOf(handle)].pathPoints[0];
}

function moveGrabHandles(app, move) {
  const grabPath = app.activeDocument.pathItems.getByName(GRAB_PATH);
  for (const handle of move.handles) {
    const point = handlePoint(grabPath, handle);
    point.anchor = [
      point.anchor[0] + move.offset[0],
      point.anchor[1] + move.offset[1],
    ];
  }
}

function between(start, end, fraction) {
  return [
    start[0] + (end[0] - start[0]) * fraction,
    start[1] + (end[1] - start[1]) * fraction,
  ];
}

function pointPath(anchor) {
  return [{ entireSubPath: [{ anchor }] }];
}

function segment(start, end) {
  return { entireSubPath: [{ anchor: start }, { anchor: end }] };
}

// Two lines meeting at the vanishing point: one towards the center of vision, one
// towards a point below it.
function linesPath(anchor, centerOfVision) {
  const below = [centerOfVision[0], centerOfVision[1] + 150];

  return [
    segment(between(anchor, centerOfVision, 0.3), between(anchor, centerOfVision, 0.6)),
    segment(between(anchor, below, 0.25), between(anchor, below, 0.5)),
  ];
}

function gridAnchors(app) {
  const grid = app.activeDocument.pathItems.getByName(GRID_PATH);
  const anchors = {};
  for (const handle of HANDLE_ORDER) {
    anchors[handle] = handlePoint(grid, handle).anchor.slice();
  }

  return anchors;
}

function matchInputPaths(input, anchors) {
  const asPoints = {
    left: pointPath(anchors.left),
    top: pointPath(anchors.top),
    right: pointPath(anchors.right),
  };
  const byInput = {
    points: () => asPoints,
    lines: () => ({
      left: linesPath(anchors.left, anchors.centerOfVision),
      top: linesPath(anchors.top, anchors.centerOfVision),
      right: linesPath(anchors.right, anchors.centerOfVision),
    }),
    missingTop: () => ({ left: asPoints.left, right: asPoints.right }),
    sameSide: () => ({
      ...asPoints,
      right: pointPath(between(anchors.left, anchors.centerOfVision, 0.5)),
    }),
  };

  return byInput[input]();
}

function addMatchPaths(app, input) {
  const paths = matchInputPaths(input, gridAnchors(app));
  for (const [side, subPaths] of Object.entries(paths)) {
    app.activeDocument.pathItems.add(MATCH_PATHS[side], subPaths);
  }
}

// Image > Crop: Photoshop shifts every path by the crop's top-left corner
// and the canvas takes the crop's size.
function cropDocument(app, crop) {
  const grid = app.activeDocument.pathItems.getByName(GRID_PATH);
  for (const subPath of grid.subPathItems) {
    for (const point of subPath.pathPoints) {
      point.anchor = [point.anchor[0] - crop.left, point.anchor[1] - crop.top];
    }
  }
  app.activeDocument.width = crop.width;
  app.activeDocument.height = crop.height;
}

module.exports = { moveGrabHandles, addMatchPaths, cropDocument };
