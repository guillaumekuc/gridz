// Runs in Photoshop (DoJavaScriptFile, main engine): replays the golden
// scenarios on real documents and returns what each one left, as JSON.
// run.js writes the scenarios and the host script path in front of this file
// (GRIDZ_TEST = { hostFile, imageFolder, scenarios }). ES3: no JSON, no Array.map.
(function runGoldenInPhotoshop(testInput) {
  var BACKSLASH = /\\/g;
  var DOUBLE_QUOTE = /"/g;
  var NEW_LINE = /\n/g;
  var CARRIAGE_RETURN = /\r/g;
  var UNSAFE_NAME = /[^A-Za-z0-9_.-]+/g;
  // 0–9: the grid is thin lines on white, so the highest costs little time.
  var PNG_COMPRESSION = 9;
  var alerts = [];

  // An alert opens a modal dialog, which blocks COM: recorded instead.
  function recordAlert(message) {
    alerts.push(String(message));
  }

  function quote(text) {
    return '"' + String(text).replace(BACKSLASH, '\\\\').replace(DOUBLE_QUOTE, '\\"')
      .replace(NEW_LINE, '\\n').replace(CARRIAGE_RETURN, '\\r') + '"';
  }

  function toJson(value) {
    var parts = [];
    var key;
    if (value === null || value === undefined) {
      return 'null';
    }
    // Handles of a vanishing point at infinity sit at ±Infinity: kept as text.
    if (typeof value === 'number') {
      return isFinite(value) ? String(value) : quote(value);
    }
    if (typeof value === 'boolean') {
      return String(value);
    }
    if (typeof value === 'string') {
      return quote(value);
    }
    if (Object.prototype.toString.call(value) === '[object Array]') {
      for (key = 0; key < value.length; key++) {
        parts.push(toJson(value[key]));
      }
      return '[' + parts.join(',') + ']';
    }

    for (key in value) {
      if (value.hasOwnProperty(key)) {
        parts.push(quote(key) + ':' + toJson(value[key]));
      }
    }

    return '{' + parts.join(',') + '}';
  }

  // coordinates: [x, y], or [x, y, handleX, handleY] for a point whose bezier
  // handle (rightDirection) is off the anchor.
  function pointInfo(coordinates) {
    var point = new PathPointInfo();
    point.kind = PointKind.CORNERPOINT;
    point.anchor = [coordinates[0], coordinates[1]];
    point.leftDirection = point.anchor;
    point.rightDirection = coordinates.length > 2 ? [coordinates[2], coordinates[3]] : point.anchor;

    return point;
  }

  function subPathInfo(anchors) {
    var subPath = new SubPathInfo();
    var points = [];
    var index;
    for (index = 0; index < anchors.length; index++) {
      points.push(pointInfo(anchors[index]));
    }
    subPath.operation = ShapeOperation.SHAPEADD;
    subPath.closed = false;
    subPath.entireSubPath = points;

    return subPath;
  }

  // What the user draws with the pen tool. A path's points cannot be moved
  // from a script, so a moved Grab handle is the path drawn again.
  function drawUserPath(name, subPaths) {
    var infos = [];
    var index;
    for (index = 0; index < subPaths.length; index++) {
      infos.push(subPathInfo(subPaths[index]));
    }
    try {
      app.activeDocument.pathItems.getByName(name).remove();
    } catch (missing) {
      // Not drawn yet.
    }

    app.activeDocument.pathItems.add(name, infos);
  }

  // The same shape as pointInfo takes.
  function readPoint(pathPoint) {
    var anchor = pathPoint.anchor;
    var handle = pathPoint.rightDirection;
    if (handle[0] === anchor[0] && handle[1] === anchor[1]) {
      return [anchor[0], anchor[1]];
    }

    return [anchor[0], anchor[1], handle[0], handle[1]];
  }

  function readSubPath(subPathItem) {
    var anchors = [];
    var index;
    for (index = 0; index < subPathItem.pathPoints.length; index++) {
      anchors.push(readPoint(subPathItem.pathPoints[index]));
    }

    return anchors;
  }

  function readPaths(document) {
    var paths = [];
    var pathIndex;
    var subIndex;
    var subPaths;
    for (pathIndex = 0; pathIndex < document.pathItems.length; pathIndex++) {
      subPaths = [];
      for (subIndex = 0; subIndex < document.pathItems[pathIndex].subPathItems.length; subIndex++) {
        subPaths.push(readSubPath(document.pathItems[pathIndex].subPathItems[subIndex]));
      }
      paths.push({ name: document.pathItems[pathIndex].name, subPaths: subPaths });
    }

    return paths;
  }

  // The grid printed to a layer (the panel's Print), the document saved as a
  // PNG copy for the agent to read. Returns the file name, or why it failed.
  function saveImage(document, id, runStep) {
    var file = new File(testInput.imageFolder + '/' + id.replace(UNSAFE_NAME, '-') + '.png');
    var options = new PNGSaveOptions();
    options.compression = PNG_COMPRESSION;
    try {
      if (document.pathItems.length > 0) {
        runStep({ call: 'Gridz.printGrid();' });
      }
      document.saveAs(file, options, true, Extension.LOWERCASE);
    } catch (error) {
      return 'error: ' + error.message;
    }

    return file.name;
  }

  function newDocument(canvas) {
    var rulerUnits = app.preferences.rulerUnits;
    var document;
    app.preferences.rulerUnits = Units.PIXELS;
    try {
      document = app.documents.add(canvas.width, canvas.height, 72, 'Gridz test', NewDocumentMode.RGB);
    } finally {
      app.preferences.rulerUnits = rulerUnits;
    }

    return document;
  }

  // Each scenario starts from a fresh host, as each golden one gets a fresh
  // context. Inside a function, Photoshop's $.evalFile declares the host's
  // `var Gridz` in that function's scope, not the global one: the steps are
  // evaluated in a function nested here so they see it.
  function runScenario(scenario) {
    var document = newDocument(scenario.canvas);
    var result = { id: scenario.id };
    var index = -1;
    // Photoshop keeps its own alert whatever $.global.alert is set to; the
    // host code, evaluated in this scope, finds this one first.
    var alert = recordAlert;

    function runStep(step) {
      if (step.call) {
        eval(step.call);
        return;
      }

      drawUserPath(step.path, step.subPaths);
    }

    alerts = [];
    try {
      $.global.Gridz = undefined;
      $.evalFile(new File(testInput.hostFile));
      for (index = 0; index < scenario.steps.length; index++) {
        runStep(scenario.steps[index]);
      }
      result.paths = readPaths(document);
    } catch (error) {
      // Step -1: loading the host script.
      result.error = error.message + ' (step ' + index + ', ' +
        (error.fileName ? File(error.fileName).name + ' ' : '') + 'line ' + error.line + ')';
    }
    if (testInput.imageFolder && !result.error) {
      result.image = saveImage(document, scenario.id, runStep);
    }
    result.alerts = alerts;
    document.close(SaveOptions.DONOTSAVECHANGES);

    return result;
  }

  function runAll() {
    var results = [];
    var shownAlert = $.global.alert;
    var index;
    $.global.alert = recordAlert;
    try {
      for (index = 0; index < testInput.scenarios.length; index++) {
        results.push(runScenario(testInput.scenarios[index]));
      }
    } finally {
      $.global.alert = shownAlert;
    }

    return toJson(results);
  }

  return runAll();
}(GRIDZ_TEST));
