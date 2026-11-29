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

function shifted(coordinates, offset) {
  return [coordinates[0] + offset[0], coordinates[1] + offset[1]];
}

// The pen tool moves a point with its bezier handle.
function moveGrabHandles(app, move) {
  const grabPath = app.activeDocument.pathItems.getByName(GRAB_PATH);
  for (const handle of move.handles) {
    const point = handlePoint(grabPath, handle);
    point.anchor = shifted(point.anchor, move.offset);
    point.rightDirection = shifted(point.rightDirection, move.offset);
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

// Photoshop moves every path point (and bezier handle) by an affine transform:
// x' = xFromX·x + xFromY·y + xShift, and the same for y'. A coordinate at
// infinity (older paths) times a zero coefficient gives NaN, as it does in Photoshop.
function transformed(matrix, [oldX, oldY]) {
  return [
    matrix.xFromX * oldX + matrix.xFromY * oldY + matrix.xShift,
    matrix.yFromX * oldX + matrix.yFromY * oldY + matrix.yShift,
  ];
}

function transformDocument(app, matrix, size) {
  const grid = app.activeDocument.pathItems.getByName(GRID_PATH);
  for (const subPath of grid.subPathItems) {
    for (const point of subPath.pathPoints) {
      point.anchor = transformed(matrix, point.anchor);
      point.rightDirection = transformed(matrix, point.rightDirection);
    }
  }
  app.activeDocument.width = size.width;
  app.activeDocument.height = size.height;
}

// Image > Crop: every path shifts by the crop's top-left corner and the
// canvas takes the crop's size.
function cropDocument(app, crop) {
  transformDocument(app, {
    xFromX: 1, xFromY: 0, xShift: -crop.left, yFromX: 0, yFromY: 1, yShift: -crop.top,
  }, crop);
}

// Image > Image Rotation > 90° Clockwise: (x, y) goes to (height - y, x).
function rotateDocumentClockwise(app) {
  const { width, height } = app.activeDocument;
  transformDocument(app, {
    xFromX: 0, xFromY: -1, xShift: height, yFromX: 1, yFromY: 0, yShift: 0,
  }, { width: height, height: width });
}

module.exports = { moveGrabHandles, addMatchPaths, cropDocument, rotateDocumentClockwise };
