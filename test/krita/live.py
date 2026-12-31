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
    keep_drawn(engine.native)
    return engine


def keep_drawn(native):
    """native.drawn: the point lists last painted, by path name."""
    native.drawn = {}
    write_painted = native.write_painted

    def kept(document, name, point_lists):
        native.drawn[name] = point_lists
        write_painted(document, name, point_lists)
    native.write_painted = kept


def layer_tree(document):
    return [[node.name(), node.type(), [child.name() for child in node.childNodes()]]
            for node in document.rootNode().childNodes()]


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
    segments = [(points[index - 1], points[index]) for points in engine.native.drawn["Gridz"][4:] for index in range(1, len(points))]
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


def follow(engine, document, change_frame):
    """What frame_change says after change_frame(), and the camera after it."""
    old = {"width": document.width(), "height": document.height()}
    change_frame()
    document.waitForDone()
    settle()
    change = engine.native.frame_change(old)
    answer, _events = engine.call("reframe", change[0], change[1]) if change else ("", [])
    document.waitForDone()
    settle()
    return {"change": change, "camera": answer, "canvas": [document.width(), document.height()]}


def run_frames(scenario, mark):
    """Changes the layer's position does not tell apart: canvas cut and grown
    from the top left corner, image halved; the hidden guides follow."""
    document = new_document(scenario["canvas"], 150.0)
    engine = make_engine(document)
    draw(engine, scenario)
    engine.call("showGuides", 3, "orthocenter")
    engine.call("hideGuides")
    guides = "guides 3VP [Gridz]"
    result = {"guides": [json.loads(engine.native.readPath(guides))]}
    width, height = document.width(), document.height()
    for name, change in [
            ("cut", lambda: document.resizeImage(0, 0, width - 200, height - 100)),
            ("cropped", lambda: document.crop(0, 0, width - 400, height - 200)),
            ("grown", lambda: document.resizeImage(0, 0, width, height)),
            ("moved", lambda: document.resizeImage(-60, -40, width, height + 100)),
            ("halved", lambda: document.scaleImage(width // 2, (height + 100) // 2, 150, 150, "Bilinear"))]:
        result[name] = follow(engine, document, change)
        result["guides"].append(json.loads(engine.native.readPath(guides) or "null"))
        mark(name)
    result["layers"] = layer_tree(document)
    return result


def run_turn(scenario, mark):
    """An image rotation by a free angle."""
    document = new_document(scenario["canvas"], 150.0)
    engine = make_engine(document)
    draw(engine, scenario)
    mark("drawn")
    return follow(engine, document, lambda: document.rotateImage(math.radians(30)))


def run_files(scenario, mark):
    """A grid saved and reopened; a file of the first version (a Gridz group:
    handles and guides as vector layers, pixels) read, then redrawn."""
    import tempfile
    from krita import Krita
    result = {}
    document = new_document(scenario["canvas"], 150.0)
    engine = make_engine(document)
    draw(engine, scenario)
    result["drawn"] = json.loads(engine.native.readPath("Gridz"))
    name = os.path.join(tempfile.mkdtemp(prefix="gridz-krita-"), "grid.kra")
    document.setBatchmode(True)
    document.saveAs(name)
    document.waitForDone()
    mark("saved")
    reopened = Krita.instance().openDocument(name)
    second = make_engine(reopened)
    result["reopened"] = json.loads(second.native.readPath("Gridz"))
    result["reopenedLayers"] = layer_tree(reopened)
    draw(second, scenario)
    result["redrawnLayers"] = layer_tree(reopened)
    mark("reopened")

    old = new_document(scenario["canvas"], 150.0)
    third = make_engine(old)
    native = third.native
    draw(third, scenario)
    third.call("showGuides", 3, "orthocenter")
    guides = json.loads(native.readPath("guides 3VP [Gridz]"))
    group = old.createGroupLayer("Gridz")
    old.rootNode().addChildNode(group, None)
    from gridz import native as native_module, paths
    for path_name, points in [("Gridz", result["drawn"]), ("guides 3VP [Gridz]", guides)]:
        layer = old.createVectorLayer(path_name)
        group.addChildNode(layer, None)
        layer.addShapesFromSvg(paths.svg_document(path_name, points, old.width(), old.height(),
                                                   native_module.style_for(path_name)))
    pixels = native.pixel_layer("Gridz").duplicate()
    pixels.setName("Gridz grid")
    group.addChildNode(pixels, None)
    native.remove_nodes(old, [native.pixel_layer("Gridz")] + [
        node for node in old.rootNode().childNodes() if "[Gridz]" in node.name()])
    old.removeAnnotation("gridz/grid")
    old.waitForDone()
    result["oldLayers"] = layer_tree(old)
    result["oldGrid"] = json.loads(native.readPath("Gridz"))
    third.call("construct")
    result["convertedLayers"] = layer_tree(old)
    result["convertedGuides"] = [guides, json.loads(native.readPath("guides 3VP [Gridz]"))]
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
        result["layers"] = layer_tree(document)
        result["guidesKept"] = json.loads(engine.native.readPath("guides 3VP [Gridz]"))
        result["printedOpacity"] = [child.opacity() for node in document.rootNode().childNodes()
                                    for child in node.childNodes() if node.name().startswith("Gridz [")]
        result["printedKinds"] = [[child.type(), child.locked()] for node in document.rootNode().childNodes()
                                  for child in node.childNodes() if node.name().startswith("Gridz [")]
        engine.call("deleteGrid")
        result["afterDelete"] = engine.native.hasPath("Gridz")
        result["afterDeleteLayers"] = layer_tree(document)
    finally:
        document.close()
    return result


def check_signs(panel):
    """The center of vision as shown once typed: X, then Y in px (up is +),
    then a curvature, which has no negative side, then the rotations."""
    shown = []
    for name, text in [("cvx", "25"), ("cvx", "+30 %"), ("cvx", "-25"), ("cvx", "0"),
                       ("cvy", "0 px"), ("cvy", "0"), ("curvature", "40"), ("curvature", "0"),
                       ("rx", "20"), ("rx", "-20"), ("rx", "0"), ("ry", "+35"), ("ry", "0"),
                       ("rz", "8"), ("rz", "0")]:
        panel.fields[name].setText(text)
        panel.fields[name].fired.emit()
        shown.append(panel.fields[name].text())
    return shown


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


def dock_like_krita(panel):
    """What Krita does to a docker's layout when it docks it
    (KisMainWindow::createDockWidget): measured without it, the panel shows
    margins its window never has."""
    panel.layout().setContentsMargins(1, 1, 1, 1)


def check_spacing(panel):
    """Per docker height, the px above the Drag grab and between it and
    Persp. Match; then, in the bottom bar, between the buttons and on each
    side of them; the px beside and under the bar; whether its buttons are
    flat; the panel's background and the bar's, in a dark and a light theme."""
    from PyQt5.QtCore import QPoint, QRect
    from PyQt5.QtWidgets import QApplication

    def place(widget):
        return QRect(widget.mapTo(panel, QPoint(0, 0)), widget.size())

    panel.show()
    around = []
    for height in [panel.minimumSizeHint().height(), 600, 900]:
        panel.resize(230, height)
        QApplication.processEvents()
        density, grab, match = [place(widget) for widget in
                                (panel.fields["density"], panel.drag_grab, panel.match_toggle)]
        around.append([grab.top() - density.bottom() - 1, match.top() - grab.bottom() - 1])
    bar = [panel.print_button, panel.visibility_button, panel.delete_button]
    printer, eye, delete = [place(button) for button in bar]
    strip = place(panel.grid_bar)
    backgrounds = [bar_backgrounds(panel, *colors) for colors in [("#1e1e1e", "#cdcdcd"), ("#eff0f1", "#232629")]]
    panel.hide()
    return {"aroundGrab": around,
            "barGaps": [eye.left() - printer.right() - 1, delete.left() - eye.right() - 1],
            "barSides": [printer.left(), panel.width() - delete.right() - 1],
            "barEdges": [strip.left(), panel.width() - strip.right() - 1, panel.height() - strip.bottom() - 1],
            "isFlat": all(button.autoRaise() for button in bar), "backgrounds": backgrounds}


def bar_backgrounds(panel, window, text):
    """The grey painted beside the Drag grab and at the bar's left end, in a
    theme of these colours."""
    from PyQt5.QtGui import QColor, QPalette
    from PyQt5.QtWidgets import QApplication
    before = QPalette(panel.palette())
    palette = QPalette(before)
    palette.setColor(QPalette.Window, QColor(window))
    palette.setColor(QPalette.WindowText, QColor(text))
    panel.setPalette(palette)
    QApplication.processEvents()
    image = panel.grab().toImage()
    bar = panel.grid_bar.geometry()
    greys = [image.pixelColor(bar.left() + 2, y).green() for y in (bar.top() - 4, bar.center().y())]
    panel.setPalette(before)
    return greys


def check_field_gaps(panel):
    """Per docker size, the px above the first field, then between the fields
    that don't touch, top to bottom."""
    from PyQt5.QtCore import QPoint
    from PyQt5.QtWidgets import QApplication
    fields = panel.fields
    gaps = []
    panel.show()
    for width, height in [(230, panel.minimumSizeHint().height()), (305, 550), (305, 900)]:
        panel.resize(width, height)
        QApplication.processEvents()
        tops = {name: field.mapTo(panel, QPoint(0, 0)).y() for name, field in fields.items()}
        gaps.append([tops["cvx"]] + [
            tops[below] - tops[above] - fields[above].height()
            for above, below in [("cvy", "fov"), ("fLength", "curvature"), ("curvature", "rx"), ("rz", "density")]])
    panel.hide()
    return gaps


def check_room(panel):
    """Docker sizes to [the Drag grab's circle, px left under the bottom
    bar], then the px between the fields' right edge and the panel's.
    GRIDZ_LIVE_SHOTS: a png of each."""
    from PyQt5.QtCore import QPoint
    from PyQt5.QtWidgets import QApplication
    folder = os.environ.get("GRIDZ_LIVE_SHOTS")
    sizes = []
    panel.show()
    for width, height in [(230, panel.minimumSizeHint().height()), (305, 550), (305, 900)]:
        panel.resize(width, height)
        QApplication.processEvents()
        sizes.append([panel.drag_grab.diameter(), panel.height() - panel.grid_bar.geometry().bottom() - 1])
        if folder:
            panel.grab().save(os.path.join(folder, "room-%dx%d.png" % (width, panel.height())))
    field = panel.fields["fov"]
    beside = panel.width() - field.mapTo(panel, QPoint(field.width(), 0)).x()
    panel.hide()
    return {"sizes": sizes, "besideFields": beside}


def check_grab(panel):
    """The Drag grab under the mouse: the state of its ring and button idle,
    over each, pressed, released, left, and over the ring with Z locked; and
    the ring's painted opacity idle, hovered and pressed."""
    from PyQt5.QtCore import QEvent, QPoint, QPointF, Qt
    from PyQt5.QtGui import QImage, QMouseEvent
    from PyQt5.QtWidgets import QApplication, QWidget
    grab = panel.drag_grab
    states = []
    alphas = []

    def middle():
        return grab.center()

    def on_ring():
        """Read when used: painting a hidden widget lays it out again."""
        return QPointF(QPoint(round(grab.center().x()),
                              round(grab.center().y() - grab.diameter() * 0.43)))

    def mouse(kind, place, button=Qt.NoButton, buttons=Qt.NoButton):
        point = place()
        QApplication.sendEvent(grab, QMouseEvent(kind, point, QPointF(grab.mapToGlobal(point.toPoint())),
                                                 button, buttons, Qt.NoModifier))
        note()

    def note():
        states.append([grab.part_state("ring"), grab.part_state("button")])

    def ring_alpha():
        image = QImage(grab.size(), QImage.Format_ARGB32)
        image.fill(Qt.transparent)
        grab.render(image, QPoint(), flags=QWidget.RenderFlags())
        alphas.append(image.pixelColor(on_ring().toPoint()).alpha())

    note()
    ring_alpha()
    mouse(QEvent.MouseMove, middle)
    mouse(QEvent.MouseMove, on_ring)
    ring_alpha()
    mouse(QEvent.MouseButtonPress, on_ring, Qt.LeftButton, Qt.LeftButton)
    ring_alpha()
    mouse(QEvent.MouseButtonRelease, on_ring, Qt.LeftButton)
    QApplication.sendEvent(grab, QEvent(QEvent.Leave))
    note()
    panel.locks["rz"].setChecked(True)
    mouse(QEvent.MouseMove, on_ring)
    panel.locks["rz"].setChecked(False)
    QApplication.sendEvent(grab, QEvent(QEvent.Leave))
    return {"states": states, "ringAlphas": alphas, "isTracking": grab.hasMouseTracking()}


def wait_redraw(panel):
    """The redraw waiting its turn, now (no event loop runs here)."""
    panel.redraw_timer.stop()
    panel.send_pending()


def match_state(panel):
    """What shows and what can be typed in: [open, button pressed, grid
    controls, match controls], then the locked fields."""
    return [[panel.is_match_open, panel.match_toggle.isChecked(), not panel.grid_controls.isHidden(),
             not panel.match_controls.isHidden()],
            sorted(name for name, field in panel.fields.items()
                   if not field.isEnabled())]


def texts(panel):
    return {name: field.text() for name, field in panel.fields.items()}


def painted_count(native, name):
    """How many pixels of a painted path are not transparent."""
    layer, document = native.pixel_layer(name), native.document()
    return sum(1 for alpha in bytes(layer.pixelData(0, 0, document.width(), document.height()))[3::4] if alpha)


def match_layout(panel):
    """[the match button under the grid controls, every padlock shown and
    closed on the locked rows only, a click on a solved row's changes
    nothing, the axis button at the right end of its field]."""
    layout = panel.rows
    return [layout.indexOf(panel.match_toggle) == layout.indexOf(panel.grid_controls) + 1,
            are_padlocks_right(panel), is_click_refused(panel), is_axis_in_field(panel)]


def are_padlocks_right(panel):
    return all(not button.isHidden() and all(button.isChecked() != panel.fields[name].isEnabled()
                                             for name in panel.locked_fields[key])
               for key, button in panel.locks.items())


def is_click_refused(panel):
    panel.locks["rx"].click()
    return panel.locks["rx"].isChecked() and not panel.fields["rx"].isEnabled()


def is_axis_in_field(panel):
    panel.layout().activate()
    button, field = panel.axis_button.geometry(), panel.fields["fov"].geometry()
    return field.contains(button.center()) and button.right() == field.right()


def bend_guides(native, name):
    """The guides dragged by hand to a far-off camera that still solves:
    every end moved, unevenly."""
    lists = json.loads(native.readPath(name))
    bent = [[[point[0] * 0.6 + 40 * index, point[1] * 0.7 + 25 * index] for point in points]
            for index, points in enumerate(lists)]
    native.write_vector(native.document(), name, bent)


def shoot(panel, name):
    """GRIDZ_LIVE_SHOTS: a folder for pngs of the docker."""
    folder = os.environ.get("GRIDZ_LIVE_SHOTS")
    if folder:
        panel.resize(250, panel.sizeHint().height())
        panel.grab().save(os.path.join(folder, name + ".png"))


def settle():
    """Layouts and zero timers, as Krita's event loop would run them."""
    from PyQt5.QtWidgets import QApplication
    for _turn in range(5):
        QApplication.processEvents()


def run_match_height(scenario):
    """The docker between two others in a window, then floating: every dock's
    height before Persp. Match, while it is open, and after Cancel; then
    before and after Validate over a grid."""
    from PyQt5.QtCore import Qt
    from PyQt5.QtWidgets import QDockWidget, QMainWindow, QTextEdit
    from gridz import panel as panel_module
    document = new_document(scenario["canvas"], 150.0)
    window = QMainWindow()
    window.setCentralWidget(QTextEdit())
    panel = panel_module.GridzPanel()
    panel.frame_timer.stop()
    panel.engine.native.document = lambda: document
    docks = []
    for content in [QTextEdit(), panel, QTextEdit()]:
        dock = QDockWidget(window)
        dock.setWidget(content)
        window.addDockWidget(Qt.RightDockWidgetArea, dock)
        docks.append(dock)
    dock_like_krita(panel)
    window.resize(900, 1000)
    window.show()
    panel.init_gridz()
    settle()

    def heights():
        settle()
        return [dock.height() for dock in docks]

    def through_match(close):
        window.resizeDocks(docks, [300, 1, 300], Qt.Vertical)
        steps = [heights()]
        panel.open_match()
        steps.append(heights())
        close()
        return steps + [heights()]

    result = {"cancelled": through_match(panel.cancel_match)}
    panel.generate()
    result["validated"] = through_match(panel.perspective_match)
    docks[1].setFloating(True)
    settle()
    docks[1].resize(260, 1)
    result["floating"] = through_match(panel.cancel_match)
    window.hide()
    return result


def run_match_panel(scenario):
    """Persp. Match as a mode of the panel, on a document of its own: read-only
    values, resets after a bad match, one vanishing point, Cancel, with and
    without a grid."""
    from gridz import panel as panel_module
    document = new_document(scenario["canvas"], 150.0)
    result = {}
    panel = panel_module.GridzPanel()
    panel.frame_timer.stop()
    panel.engine.native.document = lambda: document
    native = panel.engine.native
    fields = panel.fields
    guides = "guides 3VP [Gridz]"
    panel.init_gridz()
    for name, text in [("cvx", "10"), ("fov", "70"), ("rx", "20"), ("ry", "35")]:
        fields[name].setText(text)
        fields[name].fired.emit()
        wait_redraw(panel)
    result["typed"] = texts(panel)
    result["rest"] = match_state(panel)
    shoot(panel, "rest-no-grid")
    # No grid: the guides are seeded from the values alone.
    panel.open_match()
    panel.poll_guides()
    result["open"] = match_state(panel)
    result["solved"] = texts(panel)
    result["layout"] = match_layout(panel)
    shoot(panel, "matching")
    seeded = json.loads(native.readPath(guides))
    bend_guides(native, guides)
    panel.poll_guides()
    result["bent"] = [texts(panel), panel.match_button.isEnabled()]
    panel.reset_guides()
    result["resetAll"] = [seeded, json.loads(native.readPath(guides)), texts(panel), panel.match_button.isEnabled()]
    bend_guides(native, guides)
    panel.poll_guides()
    for index in range(3):
        panel.reset_guide(index)
    result["resetEach"] = json.loads(native.readPath(guides))
    # The guides' layer deleted by hand.
    native.path_layer(guides).remove()
    panel.poll_guides()
    result["lost"] = [panel.match_status.text(), panel.match_button.isEnabled()]
    panel.reset_guide(0)
    result["found"] = [json.loads(native.readPath(guides)), panel.match_button.isEnabled()]
    # Subdivisions while matching: the preview follows, scrubbed or typed; no grid drawn.
    result["density"] = [painted_count(native, "preview [Gridz]")]
    for text, signal in [("128", "scrubbed"), ("32", "fired")]:
        fields["density"].setText(text)
        getattr(fields["density"], signal).emit()
        wait_redraw(panel)
        result["density"].append(painted_count(native, "preview [Gridz]"))
    result["densityKept"] = [fields["density"].text(), native.hasPath("Gridz")]
    panel.cancel_match()
    result["cancelled"] = [texts(panel), match_state(panel), native.kept_guides(), native.hasPath("Gridz"),
                           [node.name() for node in document.rootNode().childNodes()]]
    # One vanishing point: the lens and the roll stay the user's.
    panel.generate()
    result["gridBefore"] = native.readPath("Gridz")
    # The user's own locks, Subdivisions' too, come back after the match.
    for key in ["cvy", "density"]:
        panel.locks[key].setChecked(True)
    panel.open_match()
    result["ownLocks"] = [sorted(key for key, button in panel.locks.items() if button.isChecked())]
    panel.cancel_match()
    result["ownLocks"].append(sorted(key for key, button in panel.locks.items() if button.isChecked()))
    for key in ["cvy", "density"]:
        panel.locks[key].setChecked(False)
    panel.open_match()
    panel.vp_count.setCurrentIndex(0)
    panel.set_match_count(0)
    result["one"] = match_state(panel)
    for name, text in [("fLength", "50 mm"), ("rz", "8")]:
        fields[name].setText(text)
        fields[name].fired.emit()
        wait_redraw(panel)
    result["oneTyped"] = [fields[name].text() for name in ["fLength", "rz"]]
    panel.reset_guide(0)
    result["oneReset"] = [fields[name].text() for name in ["fLength", "rz"]]
    panel.toggle_visibility()
    panel.print_grid()
    result["shortcuts"] = [node.name() for node in document.rootNode().childNodes() if node.visible()]
    shoot(panel, "matching-one")
    panel.perspective_match()
    _answer, events = panel.call("fetchFromPath")
    result["oneMatched"] = [events_named(events, "varArray")[-1], match_state(panel), native.kept_guides()["name"]]
    result["layoutAfter"] = [are_padlocks_right(panel), is_axis_in_field(panel)]
    # Guides kept from that match: Cancel gives them back as they were.
    kept, grid = native.kept_guides(), native.readPath("Gridz")
    before = texts(panel)
    panel.open_match()
    bend_guides(native, "guides 1VP [Gridz]")
    panel.poll_guides()
    panel.set_match_count(2)
    bent = texts(panel)
    panel.cancel_match()
    result["cancelledAgain"] = [before != bent, texts(panel) == before, native.kept_guides() == kept,
                                native.readPath("Gridz") == grid, panel.match_count,
                                native.pixel_layer("Gridz").visible(), panel.is_grid_hidden]
    shoot(panel, "rest")
    return result


def run_panel(scenario):
    """The docker's panel driven like a user: defaults, Generate, a typed
    and a dragged value, Print, Hide, Persp. Match, a crop followed, Delete."""
    from PyQt5.QtWidgets import QMessageBox
    from gridz import panel as panel_module
    document = new_document(scenario["canvas"], 150.0)
    result = {}
    panel = panel_module.GridzPanel()
    dock_like_krita(panel)
    panel.frame_timer.stop()
    panel.engine.native.document = lambda: document
    native = panel.engine.native
    fields = panel.fields
    panel.init_gridz()
    result["defaults"] = [fields[name].text() for name in ["cvx", "cvy", "fov", "fLength", "rx", "density"]]
    result["signs"] = check_signs(panel)
    result["fields"] = check_fields(panel)
    result["grab"] = check_grab(panel)
    panel.generate()
    result["spacing"] = check_spacing(panel)
    result["room"] = check_room(panel)
    result["fieldGaps"] = check_field_gaps(panel)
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
    result["shownAgain"] = [panel.is_grid_hidden, native.pixel_layer("Gridz").visible()]
    panel.open_match()
    result["guides"] = native.hasPath("guides 3VP [Gridz]")
    panel.poll_guides()
    # Bottom to top, the live ones only.
    result["matchLayers"] = [[node.name(), node.visible()] for node in document.rootNode().childNodes()
                             if node.name() == "Gridz" or "[Gridz]" in node.name()]
    result["vpStates"] = [row[1].text() for row in panel.vp_rows]
    panel.perspective_match()
    result["afterMatch"] = [panel.is_match_open, panel.match_controls.isHidden(),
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
                              len(json.loads(native.readPath("Gridz")))]
    panel.open_match()
    result["curvedNote"] = panel.match_status.text()
    panel.perspective_match()
    result["straightened"] = fields["curvature"].text()
    result["closedLayers"] = [node.name() for node in document.rootNode().childNodes()]
    fields["curvature"].setText("60")
    fields["curvature"].fired.emit()
    fields["fov"].setText("220")
    fields["fov"].fired.emit()
    wait_redraw(panel)
    panel.open_match()
    result["reopenedGuides"] = native.path_layer("guides 3VP [Gridz]") is not None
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
    "frames", "turn", "files", "panel", "matchPanel" and "matchHeight" (the docker, same reason), or "rest" (Persp. Match and Print,
    then the grids)."""
    with open(os.environ["GRIDZ_LIVE_IN"], encoding="utf-8") as source:
        task = json.load(source)
    stage = os.environ.get("GRIDZ_LIVE_STAGE")
    output = {"stage": stage if stage in ("reframe", "frames", "turn", "files", "panel", "matchPanel",
                                                 "matchHeight") else "match"}
    save(output)
    try:
        if output["stage"] == "reframe":
            output["reframe"] = run_reframe(task["reframe"], lambda step: save(dict(output, step=step)))
        elif output["stage"] in ("frames", "turn", "files"):
            run = {"frames": run_frames, "turn": run_turn, "files": run_files}[output["stage"]]
            output[output["stage"]] = run(task["match"], lambda step: save(dict(output, step=step)))
        elif output["stage"] == "panel":
            output["panel"] = run_panel(task["match"])
        elif output["stage"] == "matchPanel":
            output["matchPanel"] = run_match_panel(task["match"])
        elif output["stage"] == "matchHeight":
            output["matchHeight"] = run_match_height(task["match"])
        else:
            output["match"] = run_match_and_print(task["match"])
            output["stage"] = "grids"
            save(output)
            output["grids"] = [run_grid(scenario, index) for index, scenario in enumerate(task["grids"])]
        output["stage"] = "done"
    except Exception:
        output["error"] = traceback.format_exc()
    save(output)
