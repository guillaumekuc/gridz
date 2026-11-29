// Does a path drawn in pixel units land on the right pixels when the
// document is not 72 dpi? If every line reads "selection 10,20,50,60",
// Gridz's 72 dpi resize on each document switch can go. Other numbers show
// the scale Photoshop applied; "empty" means the path fell off the canvas.
//   powershell -File test/photoshop/photoshop.ps1 -Script test/photoshop/resolutionProbe.jsx
// Opens and closes three throwaway documents; needs Photoshop free.
/* global SelectionType */
(function probeResolutions() {
  var lines = [];
  var rulerUnits = app.preferences.rulerUnits;
  var typeUnits = app.preferences.typeUnits;

  function corner(left, top) {
    var point = new PathPointInfo();
    point.kind = PointKind.CORNERPOINT;
    point.anchor = [left, top];
    point.leftDirection = point.anchor;
    point.rightDirection = point.anchor;

    return point;
  }

  function probe(dotsPerInch) {
    var document;
    var subPath = new SubPathInfo();
    var path;
    var bounds;
    app.preferences.rulerUnits = Units.PIXELS;
    app.preferences.typeUnits = TypeUnits.PIXELS;
    document = app.documents.add(1000, 800, dotsPerInch, 'Gridz probe ' + dotsPerInch, NewDocumentMode.RGB);
    subPath.closed = true;
    subPath.operation = ShapeOperation.SHAPEADD;
    subPath.entireSubPath = [corner(10, 20), corner(50, 20), corner(50, 60), corner(10, 60)];
    path = document.pathItems.add('probe', [subPath]);
    path.makeSelection(0, true, SelectionType.REPLACE);
    try {
      bounds = document.selection.bounds;
      lines.push(dotsPerInch + ' dpi: selection ' + parseFloat(bounds[0]) + ',' + parseFloat(bounds[1]) +
        ',' + parseFloat(bounds[2]) + ',' + parseFloat(bounds[3]));
    } catch (emptySelection) {
      lines.push(dotsPerInch + ' dpi: selection empty');
    }
    document.close(SaveOptions.DONOTSAVECHANGES);
  }

  try {
    probe(72);
    probe(300);
    probe(96);
  } catch (error) {
    lines.push('error: ' + error + ' (line ' + error.line + ')');
  } finally {
    app.preferences.rulerUnits = rulerUnits;
    app.preferences.typeUnits = typeUnits;
  }

  return lines.join('\n');
}());
