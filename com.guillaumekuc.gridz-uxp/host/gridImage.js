// The grid as pixels, for the image layer (Imaging API, Photoshop 24.4+):
// the rays the grid path holds, drawn as 1px anti-aliased lines into an
// RGBA buffer the size of the canvas, transparent elsewhere. Pure: no
// Photoshop, so the tests run it as is.
// pointLists: one list of [x, y] (more items ignored) per sub path.

const LINE_COLOR = { red: 45, green: 140, blue: 235 };
const LINE_ALPHA = 230;

// The part of segment (startX, startY)-(endX, endY) inside [0, width] x [0, height]
// (Liang-Barsky), or null: rays start at vanishing points far outside.
function clipSegment(segment, width, height) {
  const [startX, startY, endX, endY] = segment;
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const edges = [[-deltaX, startX], [deltaX, width - startX], [-deltaY, startY], [deltaY, height - startY]];
  let enter = 0;
  let leave = 1;
  for (const [direction, distance] of edges) {
    if (direction === 0 && distance < 0) {
      return null;
    }
    if (direction === 0) {
      continue;
    }
    const ratio = distance / direction;
    if (direction < 0) {
      enter = Math.max(enter, ratio);
    } else {
      leave = Math.min(leave, ratio);
    }
  }

  return enter > leave ? null : [startX + enter * deltaX, startY + enter * deltaY, startX + leave * deltaX, startY + leave * deltaY];
}

function createCanvas(width, height) {
  return { width, height, pixels: new Uint8Array(width * height * 4) };
}

// coverage 0..1 at pixel (column, row); the strongest line wins.
function plot(canvas, column, row, coverage) {
  if (column < 0 || row < 0 || column >= canvas.width || row >= canvas.height || coverage <= 0) {
    return;
  }

  const index = (row * canvas.width + column) * 4;
  const alpha = Math.round(LINE_ALPHA * Math.min(coverage, 1));
  if (alpha <= canvas.pixels[index + 3]) {
    return;
  }
  canvas.pixels[index] = LINE_COLOR.red;
  canvas.pixels[index + 1] = LINE_COLOR.green;
  canvas.pixels[index + 2] = LINE_COLOR.blue;
  canvas.pixels[index + 3] = alpha;
}

// Xiaolin Wu: along the main axis one step per pixel, the line's coverage
// split between the two pixels across it.
function drawLine(canvas, segment) {
  let [startX, startY, endX, endY] = segment;
  const isSteep = Math.abs(endY - startY) > Math.abs(endX - startX);
  if (isSteep) {
    [startX, startY, endX, endY] = [startY, startX, endY, endX];
  }
  if (startX > endX) {
    [startX, startY, endX, endY] = [endX, endY, startX, startY];
  }
  const gradient = endX === startX ? 0 : (endY - startY) / (endX - startX);
  const put = isSteep ? (along, across, coverage) => plot(canvas, across, along, coverage) :
    (along, across, coverage) => plot(canvas, along, across, coverage);
  for (let along = Math.round(startX); along <= Math.round(endX); along++) {
    const center = startY + gradient * (along - startX) - 0.5;
    const below = Math.floor(center);
    const fraction = center - below;
    put(along, below, 1 - fraction);
    put(along, below + 1, fraction);
  }
}

function segmentsOf(pointLists) {
  const segments = [];
  pointLists.forEach((points) => {
    for (let index = 1; index < points.length; index++) {
      segments.push([points[index - 1][0], points[index - 1][1], points[index][0], points[index][1]]);
    }
  });

  return segments;
}

// The RGBA bytes (row by row, 4 per pixel) of the lines over a transparent
// canvas of width x height pixels.
function rasterize(pointLists, width, height) {
  const canvas = createCanvas(width, height);
  segmentsOf(pointLists).forEach((segment) => {
    const clipped = clipSegment(segment, width, height);
    if (clipped) {
      drawLine(canvas, clipped);
    }
  });

  return canvas.pixels;
}

module.exports = { rasterize, clipSegment, LINE_COLOR, LINE_ALPHA };
