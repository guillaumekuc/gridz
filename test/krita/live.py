"""Run by kritarunner (test/krita/run.js): the Krita host on real Krita
documents, no window. Reads the scenarios from GRIDZ_LIVE_IN, writes what
Krita drew and answered to GRIDZ_LIVE_OUT; run.js compares it with
test/golden/expected.json and the golden checks' values.
"""
import json
import math
import os
import sys
import traceback

os.environ["GRIDZ_NO_PLUGIN"] = "1"
# The plugin folder (gridz-krita): Krita's Python ignores PYTHONPATH (see run.js).
sys.path.insert(0, os.environ["GRIDZ_PLUGIN_DIR"])

# Each scenario at one of these resolutions: the points <-> pixels scaling.
RESOLUTIONS = [72.0, 150.0, 300.0]


def settle():
    """Krita bakes a crop's offset into the layer's transform from the event
    loop, as it does in its window: let it run."""
    import time
    from PyQt5.QtWidgets import QApplication
    for _round in range(20):
        QApplication.processEvents()
        time.sleep(0.05)


def new_document(canvas, resolution):
    from krita import Krita
    return Krita.instance().createDocument(
        canvas["width"], canvas["height"], "gridz-live", "RGBA", "U8", "", resolution)


def make_engine(document):
    """The engine on this document (no window: no active document to set;
    setActiveDocument there crashes Krita on the next event loop run)."""
    from gridz.engine import Engine
    engine = Engine()
    engine.native.document = lambda: document
    return engine


def read_back(engine, name):
    """The path as Krita holds it: parsed from toSvg, not the exact copy."""
    engine.native.written.clear()
    text = engine.native.readPath(name)
    return json.loads(text) if text else None


def distance_to_segment(x, y, start, end):
    delta_x, delta_y = end[0] - start[0], end[1] - start[1]
    length = delta_x * delta_x + delta_y * delta_y
    along = 0.0 if length == 0 else max(0.0, min(1.0, ((x - start[0]) * delta_x + (y - start[1]) * delta_y) / length))
    return math.hypot(x - start[0] - along * delta_x, y - start[1] - along * delta_y)


def ray_alphas(engine, document):
    """[strongest alpha in the 3x3 pixels at the middle of the longest ray,
    alpha at a pixel 4 px or more from every ray (None if none)] in the
    grid's paint layer, or None without rays."""
    layer = engine.native.pixel_layer("Gridz")
    kept = engine.native.written.get(engine.native.path_layer("Gridz").uniqueId().toString())
    segments = [(points[index - 1], points[index]) for points in kept[1][4:] for index in range(1, len(points))]
    if layer is None or not segments:
        return None
    start, end = max(segments, key=lambda ends: math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]))
    width, height = document.width(), document.height()
    x = min(max(int((start[0] + end[0]) / 2), 1), width - 2)
    y = min(max(int((start[1] + end[1]) / 2), 1), height - 2)
    block = bytes(layer.pixelData(x - 1, y - 1, 3, 3))
    empty = None
    for step in range(1, 16):
        for column in range(16):
            candidate = (int(width * (column + 0.5) / 16), int(height * (step + 0.5) / 17))
            if all(distance_to_segment(candidate[0] + 0.5, candidate[1] + 0.5, *ends) >= 4 for ends in segments):
                empty = bytes(layer.pixelData(candidate[0], candidate[1], 1, 1))[3]
                break
        if empty is not None:
            break
    return [max(block[3::4]), empty]


def events_named(events, event_type):
    return [data for kind, data in events if kind == event_type]


def draw(engine, scenario):
    engine.call("setRayCount", scenario["rayCount"])
    engine.call("receiveVars", scenario["vars"])
    engine.call("getCanvas")
    engine.call("construct")


def run_grid(scenario, index):
    document = new_document(scenario["canvas"], RESOLUTIONS[index % len(RESOLUTIONS)])
    try:
        engine = make_engine(document)
        draw(engine, scenario)
        ray_pixels = ray_alphas(engine, document)
        grid = read_back(engine, "Gridz")
        engine.native.written.clear()
        _answer, events = engine.call("fetchFromPath")
        return {"grid": grid, "rayPixels": ray_pixels, "varArray": events_named(events, "varArray")}
    finally:
        document.close()


def run_reframe(scenario, mark):
    """Golden checkReframe on a Krita document: crop, then a 90° turn."""
    document = new_document(scenario["canvas"], 150.0)
    result = {}
    try:
        engine = make_engine(document)
        draw(engine, scenario)
        mark("drawn")
        group = document.createGroupLayer("Perspective [0, 0, 60, v]")
        document.rootNode().addChildNode(group, None)
        old = {"width": document.width(), "height": document.height()}
        mark("group")
        document.crop(300, 200, 1200, 700)
        document.waitForDone()
        settle()
        mark("crop settled")
        change = engine.native.frame_change(old)
        result["cropChange"] = change
        mark("crop change %s" % (change,))
        result["crop"], _events = engine.call("reframe", change[0], change[1]) if change else ("", [])
        result["cropGroup"] = group.name()
        # Layer removals run as image jobs: done before the next image edit,
        # as the window's event loop does between two user actions.
        document.waitForDone()
        settle()
        old = {"width": document.width(), "height": document.height()}
        mark("cropped")
        document.rotateImage(math.pi / 2)
        document.waitForDone()
        mark("rotate done")
        settle()
        mark("rotate settled")
        change = engine.native.frame_change(old)
        result["rotateChange"] = change
        mark("rotate change %s" % (change,))
        result["rotate"], _events = engine.call("reframe", change[0], change[1]) if change else ("", [])
        result["rotateGroup"] = group.name()
        mark("rotated")
    finally:
        document.close()
    return result


def run_match_and_print(scenario):
    """Guides seeded from the grid give it back; Print adds a layer in its group."""
    document = new_document(scenario["canvas"], 150.0)
    result = {}
    try:
        engine = make_engine(document)
        draw(engine, scenario)
        engine.call("showGuides", 3, "orthocenter")
        result["guides"] = read_back(engine, "guides 3VP [Gridz]")
        result["preview"], _events = engine.call("matchPreview", "orthocenter")
        result["previewPainted"] = engine.native.pixel_layer("preview [Gridz]") is not None
        result["match"], _events = engine.call("perspectiveMatch", "orthocenter")
        engine.call("printGrid")
        engine.call("printGrid")
        result["layers"] = [[node.name(), node.type(), [child.name() for child in node.childNodes()]]
                            for node in document.rootNode().childNodes()]
        result["printedOpacity"] = [child.opacity() for node in document.rootNode().childNodes()
                                    for child in node.childNodes() if node.name().startswith("Perspective")]
        result["printedKinds"] = [[child.type(), child.locked()] for node in document.rootNode().childNodes()
                                  for child in node.childNodes() if node.name().startswith("Perspective")]
        engine.call("deleteGrid")
        result["afterDelete"] = engine.native.hasPath("Gridz")
        result["afterDeleteLayers"] = [child.name() for child in engine.native.group(document).childNodes()]
    finally:
        document.close()
    return result


def check_fields(panel):
    """The number fields as laid out and under the mouse: the gap in px under
    each field of a group, and the cursor idle, scrubbed, after a scrub,
    clicked to type, after Enter, locked. GRIDZ_LIVE_SHOT: a png of the docker."""
    from PyQt5.QtCore import QEvent, QPointF, Qt
    from PyQt5.QtGui import QFocusEvent, QMouseEvent
    from PyQt5.QtWidgets import QApplication
    from gridz.panel import FIELD_GROUPS
    shot = panel.grab()
    if os.environ.get("GRIDZ_LIVE_SHOT"):
        shot.save(os.environ["GRIDZ_LIVE_SHOT"])
    fields = panel.fields
    gaps = [fields[below].geometry().top() - fields[above].geometry().bottom() - 1
            for names in FIELD_GROUPS for above, below in zip(names, names[1:])]
    field = fields["rz"]
    cursors = [field.cursor().shape()]

    def mouse(kind, x, buttons=Qt.LeftButton):
        point = QPointF(x, 8)
        QApplication.sendEvent(field, QMouseEvent(kind, point, QPointF(field.mapToGlobal(point.toPoint())),
                                                  Qt.LeftButton, buttons, Qt.NoModifier))

    def press():
        QApplication.sendEvent(field, QFocusEvent(QEvent.FocusIn, Qt.MouseFocusReason))
        mouse(QEvent.MouseButtonPress, 10)

    press()
    mouse(QEvent.MouseMove, 25)
    cursors.append(field.cursor().shape())
    scrubbed = field.text()
    mouse(QEvent.MouseMove, 10)
    mouse(QEvent.MouseButtonRelease, 10, Qt.NoButton)
    cursors.append(field.cursor().shape())
    press()
    mouse(QEvent.MouseButtonRelease, 10, Qt.NoButton)
    cursors.append(field.cursor().shape())
    QApplication.sendEvent(field, QFocusEvent(QEvent.FocusOut, Qt.OtherFocusReason))
    cursors.append(field.cursor().shape())
    panel.locks["rz"].setChecked(True)
    cursors.append(field.cursor().shape())
    panel.locks["rz"].setChecked(False)
    return {"gaps": gaps, "scrubbed": scrubbed, "cursors": [int(cursor) for cursor in cursors]}


def run_panel(scenario):
    """The docker's panel driven like a user: defaults, Generate, a typed
    and a dragged value, Print, Hide, Persp. Match, a crop followed, Delete."""
    from PyQt5.QtWidgets import QMessageBox
    from gridz import panel as panel_module
    document = new_document(scenario["canvas"], 150.0)
    result = {}
    panel = panel_module.GridzPanel()
    panel.frame_timer.stop()
    panel.engine.native.document = lambda: document
    native = panel.engine.native
    fields = panel.fields
    panel.init_gridz()
    result["defaults"] = [fields[name].text() for name in ["cvx", "cvy", "fov", "fLength", "rx", "density"]]
    result["fields"] = check_fields(panel)
    panel.generate()
    result["afterGenerate"] = [native.hasPath("Gridz"), panel.is_grid, panel.generate_button.isHidden()]
    fields["ry"].setText("30")
    fields["ry"].fired.emit()
    fields["rx"].setText("0.2 rad")
    fields["rx"].fired.emit()
    panel.redraw_timer.stop()
    panel.send_pending()
    result["typed"] = [fields["rx"].text(), fields["ry"].text()]
    panel.drag_grab.turned.emit(None, None, 12.0)
    panel.redraw_timer.stop()
    panel.send_pending()
    panel.drag_grab.released.emit()
    panel.redraw_timer.stop()
    panel.send_pending()
    _answer, events = panel.call("fetchFromPath")
    result["readBack"] = events_named(events, "varArray")
    panel.print_grid()
    result["printed"] = [node.name() for node in document.rootNode().childNodes()]
    panel.toggle_visibility()
    result["shownAgain"] = [panel.is_grid_hidden, native.path_layer("Gridz").visible()]
    panel.open_match()
    result["guides"] = native.hasPath("guides 3VP [Gridz]")
    result["guidesShownAlone"] = [layer.name() for layer in native.path_layers() if layer.visible()]
    panel.poll_guides()
    result["vpStates"] = [row[1].text() for row in panel.vp_rows]
    panel.perspective_match()
    result["afterMatch"] = [panel.is_match_open, panel.pages.currentIndex(),
                            [fields[name].text() for name in ["rx", "ry", "rz"]]]
    old = dict(panel.canvas)
    document.crop(100, 50, scenario["canvas"]["width"] - 200, scenario["canvas"]["height"] - 100)
    document.waitForDone()
    settle()
    panel.watch_document()
    panel.watch_document()
    result["afterCrop"] = [old, dict(panel.canvas), fields["cvx"].text(), fields["cvy"].text()]
    fields["curvature"].setText("60")
    fields["curvature"].fired.emit()
    fields["fov"].setText("220")
    fields["fov"].fired.emit()
    panel.redraw_timer.stop()
    panel.send_pending()
    result["curvedFields"] = [fields[name].text() for name in ["fov", "fLength", "curvature"]] + [
        fields["fov"].maximum]
    _answer, events = panel.call("fetchFromPath")
    result["curvedReadBack"] = events_named(events, "varArray")
    result["curvedLayers"] = [native.hasPath("Gridz"), native.pixel_layer("Gridz") is not None,
                              len(native.shape("Gridz").toSvg()) > 0]
    panel.open_match()
    result["curvedNote"] = panel.match_status.text()
    panel.cancel_match()
    result["afterCancel"] = [fields[name].text() for name in ["fov", "curvature"]]
    old = dict(panel.canvas)
    document.crop(50, 0, old["width"] - 100, old["height"])
    document.waitForDone()
    settle()
    panel.watch_document()
    panel.watch_document()
    result["curvedCrop"] = [dict(panel.canvas), fields["fov"].text(), fields["curvature"].text()]
    panel_module.QMessageBox.question = staticmethod(lambda *args: QMessageBox.Yes)
    panel.delete_grid()
    result["afterDelete"] = [native.hasPath("Gridz"), panel.is_grid, fields["rx"].text()]
    return result


def save(output):
    """Written after each stage: a crash of Krita leaves what was done."""
    with open(os.environ["GRIDZ_LIVE_OUT"], "w", encoding="utf-8") as target:
        json.dump(output, target)


def __main__(args):
    """GRIDZ_LIVE_STAGE: "reframe" (crop and rotation, alone in its process:
    Krita crashes running the event loop after a document was closed),
    "panel" (the docker, same reason), or "rest" (Persp. Match and Print,
    then the grids)."""
    with open(os.environ["GRIDZ_LIVE_IN"], encoding="utf-8") as source:
        task = json.load(source)
    stage = os.environ.get("GRIDZ_LIVE_STAGE")
    output = {"stage": stage if stage in ("reframe", "panel") else "match"}
    save(output)
    try:
        if output["stage"] == "reframe":
            output["reframe"] = run_reframe(task["reframe"], lambda step: save(dict(output, step=step)))
        elif output["stage"] == "panel":
            output["panel"] = run_panel(task["match"])
        else:
            output["match"] = run_match_and_print(task["match"])
            output["stage"] = "grids"
            save(output)
            output["grids"] = [run_grid(scenario, index) for index, scenario in enumerate(task["grids"])]
        output["stage"] = "done"
    except Exception:
        output["error"] = traceback.format_exc()
    save(output)
