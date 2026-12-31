"""The Gridz docker: the CEP panel (com.guillaumekuc.gridz-uxp/js/model.js and
index.html) in Qt widgets, over the Krita host (engine.py).

Settings, laid out and worded like the UXP panel: center of vision
(centered %), field of view / focal length and its axis, curvature
(curvature.py: past 180° from 50 %, the focal length the same focal
distance), rotations, subdivisions, a lock per row, double-click a label to
reset it, Generate, Drag grab with its roll ring, Print, Show/Hide, Delete.
Persp. Match, a mode of the same panel: its controls take the place of the
grid buttons, the values stay in sight and follow the guides (pairs for 1-3
vanishing points dragged with Edit Shapes, previewed live). Validate and
Cancel are the only ways out; Cancel puts values and guides back as they were
on opening. Per document: locks, axis and visibility.
A timer follows the document switch and the frame (crop, resize, rotation).
"""
import math

from PyQt5.QtCore import QEvent, QSize, Qt, QTimer
from PyQt5.QtGui import QColor, QPalette
from PyQt5.QtWidgets import (QComboBox, QGridLayout, QHBoxLayout, QLabel, QMessageBox,
                             QPushButton, QToolButton, QVBoxLayout, QWidget)

from . import curvature
from .dock import column_heights, shrink_back
from .engine import Engine, HostError
from .icons import icon
from .widgets import Bracket, DragGrab, NumField, PIXEL_VALUE, RADIAN_VALUE, first_number

FULL_FRAME_DIAGONAL_MM = math.sqrt(36 * 36 + 24 * 24)
DEFAULT_FOV_DEG = 90
DEFAULT_RAY_COUNT = 64
RAY_COUNT_RANGE = (32, 192)
AXES = ["h", "v", "k"]
AXIS_ICONS = {"h": "arrows_h", "v": "arrows_v", "k": "arrows_k"}
AXIS_NAMES = {"h": "width", "v": "height", "k": "diagonal"}
GRID_ICON_SIZE = 18
BAR_PADDING_PX = 3
# How far the bottom bar's background goes from the panel's to its text's
# colour: the step between Krita's layer list and the bar under it.
BAR_TINT = 0.03
CAMERA_FIELDS = ["cvx", "cvy", "fov", "rx", "ry", "rz", "axis", "height", "width", "curvature"]
# The settings' rows. The rows left out are gaps (ROW_GAP_PX): rows have no
# spacing of their own, so the fields of a group touch.
CENTER_ROW, FOV_ROW, CURVATURE_ROW, ROTATION_ROW, DENSITY_ROW = 0, 3, 6, 8, 12
GAP_ROWS = [2, 5, 7, 11]
ROW_GAP_PX = 8
# Between buttons side by side, and the rows of Persp. Match. Set on each
# layout: one nested in the settings' grid would inherit its 0.
ITEM_GAP_PX = 6
# Around the Drag grab and Persp. Match: a drag never starts on a neighbour.
SECTION_GAP_PX = 12
# The docker's border: as much room above the first field as between two
# fields that don't touch.
PANEL_MARGIN_PX = ROW_GAP_PX
# Krita sets this margin on a docker's own layout when it docks it, whatever
# the plugin asked for (KisMainWindow::createDockWidget): the rest of
# PANEL_MARGIN_PX goes on a layout inside, which Krita leaves alone.
KRITA_MARGIN_PX = 1
# Room for the axis button beside the centred value.
AXIS_FIELD_WIDTH_PX = 84
# Fields that touch, top to bottom.
FIELD_GROUPS = [["cvx", "cvy"], ["fov", "fLength"], ["rx", "ry", "rz"]]
# The values Persp. Match solves, by number of vanishing points: locked
# while it is open. One point keeps the lens and the roll the user sets.
SOLVED_BY_ONE = ["cvx", "cvy", "curvature", "rx", "ry"]
SOLVED_FIELDS = {1: SOLVED_BY_ONE, 2: SOLVED_BY_ONE + ["fov", "fLength", "rz"],
                 3: SOLVED_BY_ONE + ["fov", "fLength", "rz"]}
SOLVED_TIP = "Set by the guides while Persp. Match is open."
NO_GUIDES_TEXT = "No guides left: Reset guides draws them again."
CURVED_MATCH_NOTE = "Curved grid: the guides follow it at Curvature 0 %; Validate makes it straight."
# Tooltips: the UXP panel's texts.
GROUP_TIPS = {
    "center": "Origin of the grid.\nThe camera principal point: the horizon crosses it at X rotation 0.\n"
              "Double-click to center it.",
    "rotation": "Once the grid is set, turn the 3D space any way you want. Double-click to set it back to 0.",
}
ROW_TIPS = {
    "fov": "The wider the field of vision, the more of the scene fits in the canvas.\nDouble-click for 90°.",
    "fLength": "35 mm equivalent: the canvas diagonal maps to the full-frame diagonal (43.3 mm), so the "
               "value is the same on every axis. Rectilinear lens; with curvature, the same focal distance. "
               "Double-click for a 90° field of vision.",
    "curvature": "Bends the grid: 0 % straight lines, 50 % circles (stereographic), 100 % fisheye. From 50 %, "
                 "the field of vision goes past 180°. Persp. Match works on straight lines: on a curved grid "
                 "its guides follow the grid at 0 % (same focal length), and its grid comes out at 0 %. "
                 "Double-click for 0 %.",
    "density": "Rays drawn per vanishing point. Double-click for the default.",
}
FIELD_TIPS = {
    "cvx": "% from center: -100 left, +100 right. Or px.",
    "cvy": "% from center: -100 bottom, +100 top. Or px.",
    "fov": "° or rad", "fLength": "mm", "rx": "° or rad", "ry": "° or rad", "rz": "° or rad",
    "curvature": "Drag sideways or type, 0 to 100 %",
    "density": "Drag sideways or type, 32 to 192 (even)",
}
VP_NAMES = ["Left", "Right", "Vertical"]
INVALID_TEXT = "⚠ Invalid"
VP_STATE_TEXT = {"ok": "✓", "lost": INVALID_TEXT, "parallel": INVALID_TEXT}
MATCH_POLL_MS = 400
FRAME_POLL_MS = 500
# Idle time left to Krita between two drafts, so it repaints while scrubbing.
DRAFT_GAP_MS = 50
SETTINGS_GROUP = "gridz"


def krita():
    from krita import Krita
    return Krita.instance()


def centered_from_px(pixels, side, is_up):
    half = side / 2.0
    offset = half - pixels if is_up else pixels - half
    return offset / half * 100 if half else 0


def px_from_centered(percent, side, is_up):
    half = side / 2.0
    offset = percent / 100.0 * half
    return half - offset if is_up else half + offset


class GridzPanel(QWidget):
    """The docker's content; GridzDocker (plugin.py) holds it."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.engine = Engine(self)
        self.canvas = {"width": 0, "height": 0}
        self.center_px = {"x": 0, "y": 0}
        self.center_shown = {"x": "", "y": ""}
        self.axis = "h"
        self.document_id = None
        self.document_states = {}
        self.is_grid = False
        self.is_grid_hidden = False
        self.is_redrawing = False
        self.pending_redraw = None
        self.is_match_open = False
        self.match_count = 3
        self.center_mode = "orthocenter"
        # What Cancel puts back, while Persp. Match is open (match_start).
        self.before_match = None
        # The docks' heights Persp. Match was opened with (column_heights).
        self.heights_before = []
        self.match_note = ""
        self.pending_frame = None
        self.build()
        self.redraw_timer = QTimer(self, singleShot=True, timeout=self.send_pending)
        self.match_timer = QTimer(self, interval=MATCH_POLL_MS, timeout=self.poll_guides)
        self.frame_timer = QTimer(self, interval=FRAME_POLL_MS, timeout=self.watch_document)
        self.frame_timer.start()

    # Host calls

    def call(self, name, *args):
        """A host call; alerts shown after it, failures reported, not raised."""
        try:
            answer, events = self.engine.call(name, *args)
        except HostError as error:
            QMessageBox.warning(self, "Gridz", "Gridz host error in %s: %s" % (name, error))
            return None, []
        for kind, data in events:
            if kind == "alert":
                QMessageBox.information(self, "Gridz", str(data))
        return answer, events

    @staticmethod
    def event_data(events, kind):
        found = [data for event_kind, data in events if event_kind == kind]
        return found[-1] if found else None

    # Layout

    def build(self):
        docked = QVBoxLayout(self)
        docked.setContentsMargins(KRITA_MARGIN_PX, KRITA_MARGIN_PX, KRITA_MARGIN_PX, KRITA_MARGIN_PX)
        docked.setSpacing(0)
        layout = self.rows = QVBoxLayout()
        inside = PANEL_MARGIN_PX - KRITA_MARGIN_PX
        layout.setContentsMargins(inside, inside, inside, inside)
        layout.setSpacing(SECTION_GAP_PX)
        docked.addLayout(layout, 1)
        layout.addWidget(self.build_settings())
        self.match_toggle = QPushButton("Persp. Match", checkable=True)
        self.match_toggle.setToolTip("Builds the grid from guides dragged over the picture. While it is open, "
                                     "click again to get Edit Shapes back.")
        self.match_toggle.clicked.connect(self.open_match)
        self.grid_controls = self.build_grid_controls()
        layout.addWidget(self.grid_controls)
        # Under the Drag grab; the title of its controls once they show.
        layout.addWidget(self.match_toggle)
        self.match_controls = self.build_match()
        self.match_controls.hide()
        layout.addWidget(self.match_controls)
        # Everything above stays packed at the top, the grid's bar at the
        # bottom, from edge to edge.
        layout.addStretch(1)
        self.grid_bar = self.build_grid_bar()
        docked.addWidget(self.grid_bar)
        self.load_density()
        self.set_axis("h")
        self.refresh_icons()

    def reset_label(self, text, tip, fields):
        """A label whose double-click resets fields (tip says so)."""
        label = QLabel(text)
        label.setToolTip(tip)
        label.mouseDoubleClickEvent = lambda _event: self.reset_fields(fields)
        return label

    def lock_button(self, key, fields, tip="Locks the field."):
        button = QToolButton(checkable=True)
        button.setAutoRaise(True)
        button.setToolTip(tip)
        button.toggled.connect(lambda is_checked: self.on_lock(key, is_checked))
        self.locks[key] = button
        self.lock_tips[key] = tip
        self.own_locks[key] = False
        self.locked_fields[key] = fields
        return button

    def on_lock(self, key, is_checked):
        """A row Persp. Match solves stays locked until it closes."""
        if key not in self.solved_names():
            self.own_locks[key] = is_checked
        self.refresh_fields()

    def solved_names(self):
        return SOLVED_FIELDS[self.match_count] if self.is_match_open else []

    def refresh_fields(self):
        """Locked: the rows the user locked, and those Persp. Match solves
        while it is open. The user's own locks (own_locks) come back after."""
        solved = self.solved_names()
        for key, button in self.locks.items():
            is_solved = key in solved
            is_locked = is_solved or self.own_locks[key]
            button.blockSignals(True)
            button.setChecked(is_locked)
            button.blockSignals(False)
            button.setIcon(icon("LockClosed" if is_locked else "LockOpen", self.icon_color()))
            button.setToolTip(SOLVED_TIP if is_solved else self.lock_tips[key])
            for name in self.locked_fields[key]:
                field = self.fields[name]
                field.setEnabled(not is_locked)
                field.setToolTip(SOLVED_TIP if is_solved else FIELD_TIPS[name])

    # Icons: the UXP panel's (icons.py), in the theme's text colour, drawn
    # again when Krita's theme changes.

    def icon_color(self):
        return self.palette().color(QPalette.ButtonText)

    def tint_grid_bar(self):
        window, text = [self.palette().color(role) for role in (QPalette.Window, QPalette.WindowText)]
        mixed = [round(back + (front - back) * BAR_TINT)
                 for back, front in zip(window.getRgb()[:3], text.getRgb()[:3])]
        palette = QPalette()  # Only this colour is the bar's own, the others follow the theme.
        palette.setColor(QPalette.Window, QColor(*mixed))
        self.grid_bar.setPalette(palette)

    def refresh_icons(self):
        self.tint_grid_bar()
        color = self.icon_color()
        for field in self.fields.values():
            field.restyle(self.palette())
        for button in self.locks.values():
            button.setIcon(icon("LockClosed" if button.isChecked() else "LockOpen", color))
        self.axis_button.setIcon(icon(AXIS_ICONS[self.axis], color))
        self.print_button.setIcon(icon("printer", color, GRID_ICON_SIZE))
        self.delete_button.setIcon(icon("delete", color, GRID_ICON_SIZE))
        self.visibility_button.setIcon(icon("invisible" if self.is_grid_hidden else "visible", color,
                                            GRID_ICON_SIZE))
        self.drag_grab.update()

    def changeEvent(self, event):
        super().changeEvent(event)
        if event.type() in (QEvent.PaletteChange, QEvent.StyleChange) and hasattr(self, "delete_button"):
            self.refresh_icons()

    def build_settings(self):
        """Laid out like the UXP panel: "Center of vision" and "Rotation"
        group labels with a bracket over their rows, Field of Vision and
        Focal length sharing a bracket, a lock and the axis button,
        Curvature, Subdivisions. Columns: group label, bracket, row label,
        field, bracket, lock. The axis button sits in the Field of Vision
        field: a column of its own would narrow every field."""
        page = QWidget()
        grid = QGridLayout(page)
        grid.setContentsMargins(0, 0, 0, 0)
        grid.setColumnStretch(3, 1)
        grid.setVerticalSpacing(0)
        for row in GAP_ROWS:
            grid.setRowMinimumHeight(row, ROW_GAP_PX)
        self.locks = {}
        self.lock_tips = {}
        self.own_locks = {}
        self.locked_fields = {}
        self.fields = {
            "cvx": NumField(" %", is_signed=True), "cvy": NumField(" %", is_signed=True),
            "fov": NumField("°", 0, curvature.STRAIGHT_FOV_MAX_DEG), "fLength": NumField(" mm", 1),
            "curvature": NumField(" %", 0, 100),
            "rx": NumField("°", -180, 180, is_wrapping=True, is_signed=True),
            "ry": NumField("°", -180, 180, is_wrapping=True, is_signed=True),
            "rz": NumField("°", -180, 180, is_wrapping=True, is_signed=True),
            "density": NumField("", RAY_COUNT_RANGE[0], RAY_COUNT_RANGE[1], step=2),
        }
        fields = self.fields
        for names in FIELD_GROUPS:
            for name in names:
                fields[name].place = "mid"
            fields[names[0]].place = "top"
            fields[names[-1]].place = "bot"
        self.add_group(grid, CENTER_ROW, "Center of\nvision", GROUP_TIPS["center"], [
            ("X", "cvx", "% from center: -100 left, +100 right. Or px. Double-click for 0."),
            ("Y", "cvy", "% from center: -100 bottom, +100 top. Or px. Double-click for 0."),
        ])
        grid.addWidget(self.reset_label("Field of Vision", ROW_TIPS["fov"], ["fov"]), FOV_ROW, 0, 1, 3)
        grid.addWidget(fields["fov"], FOV_ROW, 3)
        fields["fov"].setMinimumWidth(AXIS_FIELD_WIDTH_PX)
        grid.addWidget(self.reset_label("Focal length", ROW_TIPS["fLength"], ["fov"]), FOV_ROW + 1, 0, 1, 3)
        grid.addWidget(fields["fLength"], FOV_ROW + 1, 3)
        grid.addWidget(Bracket(is_left=False), FOV_ROW, 4, 2, 1)
        grid.addWidget(self.lock_button("fov", ["fov", "fLength"], "Locks both fields."),
                       FOV_ROW, 5, 2, 1)
        self.axis_button = QToolButton()
        self.axis_button.setAutoRaise(True)
        self.axis_button.clicked.connect(self.cycle_axis)
        grid.addWidget(self.axis_button, FOV_ROW, 3, Qt.AlignRight | Qt.AlignVCenter)
        grid.addWidget(self.reset_label("Curvature", ROW_TIPS["curvature"], ["curvature"]),
                       CURVATURE_ROW, 0, 1, 3)
        grid.addWidget(fields["curvature"], CURVATURE_ROW, 3)
        grid.addWidget(self.lock_button("curvature", ["curvature"]), CURVATURE_ROW, 5)
        self.add_group(grid, ROTATION_ROW, "Rotation", GROUP_TIPS["rotation"], [
            ("X", "rx", "Pitch: tilts the view up or down, the horizon moves. Double-click for 0."),
            ("Y", "ry", "Yaw: turns the view left or right, the vanishing points slide along the horizon. "
                        "Double-click for 0."),
            ("Z", "rz", "Roll: tilts the horizon. Double-click for 0."),
        ])
        grid.addWidget(self.reset_label("Subdivisions", ROW_TIPS["density"], ["density"]),
                       DENSITY_ROW, 0, 1, 3)
        grid.addWidget(fields["density"], DENSITY_ROW, 3)
        grid.addWidget(self.lock_button("density", ["density"], "Locks the subdivisions."),
                       DENSITY_ROW, 5)
        for name in ["cvx", "cvy", "fov", "fLength", "curvature", "rx", "ry", "rz"]:
            fields[name].scrubbed.connect(self.on_scrub(name))
            fields[name].fired.connect(self.on_fire(name))
        fields["density"].scrubbed.connect(self.draft_density)
        fields["density"].fired.connect(self.update_density)
        self.refresh_fields()
        return page

    def build_grid_controls(self):
        """Generate, or the Drag grab once there is a grid."""
        page = QWidget()
        buttons = QVBoxLayout(page)
        buttons.setContentsMargins(0, 0, 0, 0)
        buttons.setSpacing(SECTION_GAP_PX)
        self.generate_button = QPushButton("Generate")
        self.generate_button.setToolTip("Set the values, then Generate. Or build the grid from "
                                        "vanishing points in Persp. Match.")
        self.generate_button.clicked.connect(self.generate)
        buttons.addWidget(self.generate_button)
        self.drag_grab = DragGrab()
        fields = self.fields
        self.drag_grab.read_rotation = lambda: tuple(fields[name].number() for name in ["rx", "ry", "rz"])
        self.drag_grab.read_locks = lambda: tuple(not fields[name].isEnabled() for name in ["rx", "ry", "rz"])
        self.drag_grab.turned.connect(self.on_drag_turn)
        self.drag_grab.released.connect(self.commit)
        buttons.addWidget(self.drag_grab)
        return page

    def build_grid_bar(self):
        """The grid's actions, as the bar under Krita's layer list: flat
        icons, centred, on a background of its own (tint_grid_bar)."""
        bar = QWidget()
        bar.setAutoFillBackground(True)
        row = QHBoxLayout(bar)
        row.setContentsMargins(0, BAR_PADDING_PX, 0, BAR_PADDING_PX)
        row.setSpacing(ITEM_GAP_PX)
        self.print_button = QToolButton()
        self.print_button.setToolTip("Copies the grid to a new layer.")
        self.print_button.clicked.connect(self.print_grid)
        self.visibility_button = QToolButton()
        self.visibility_button.setToolTip("Shows or hides the grid.")
        self.visibility_button.clicked.connect(self.toggle_visibility)
        self.delete_button = QToolButton()
        self.delete_button.setToolTip("Deletes the grid.")
        self.delete_button.clicked.connect(self.delete_grid)
        for button in [self.print_button, self.visibility_button, self.delete_button]:
            button.setAutoRaise(True)
            button.setIconSize(QSize(GRID_ICON_SIZE, GRID_ICON_SIZE))
            row.addWidget(button)
        row.insertStretch(0, 1)
        row.addStretch(1)
        return bar

    def add_group(self, grid, first_row, text, tip, rows):
        """A group label and a bracket over rows of (label, field, tip): the
        group label resets them all, each row label its own field."""
        names = [name for _label, name, _tip in rows]
        grid.addWidget(self.reset_label(text, tip, names), first_row, 0, len(rows), 1)
        grid.addWidget(Bracket(is_left=True), first_row, 1, len(rows), 1)
        for offset, (label, name, row_tip) in enumerate(rows):
            grid.addWidget(self.reset_label(label, row_tip, [name]), first_row + offset, 2)
            grid.addWidget(self.fields[name], first_row + offset, 3)
            grid.addWidget(self.lock_button(name, [name]), first_row + offset, 5)

    def build_match(self):
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(ROW_GAP_PX)
        row = QHBoxLayout()
        row.addWidget(QLabel("Number of vanishing points"))
        self.vp_count = QComboBox()
        self.vp_count.addItems(["1", "2", "3"])
        self.vp_count.setCurrentIndex(2)
        self.vp_count.setToolTip("How many vanishing points the guides match. Each one is a pair of guide "
                                 "lines: drag their ends with Edit Shapes (picked for you; click Persp. "
                                 "Match again to get it back). The solved grid shows under them.")
        self.vp_count.activated.connect(self.set_match_count)
        row.addWidget(self.vp_count)
        layout.addLayout(row)
        self.vp_rows = []
        for number in range(3):
            line = QHBoxLayout()
            name = QLabel("VP %d · %s" % (number + 1, VP_NAMES[number]))
            state = QLabel("")
            reset = QToolButton(text="↺")
            reset.setToolTip("Seeds this pair of guides again.")
            reset.clicked.connect(lambda _checked, index=number: self.reset_guide(index))
            for widget in [name, state, reset]:
                line.addWidget(widget)
            layout.addLayout(line)
            self.vp_rows.append((name, state, reset))
        row = QHBoxLayout()
        row.addWidget(QLabel("Center of vision"))
        self.center_combo = QComboBox()
        for value, text in [("orthocenter", "Orthocenter"), ("canvas", "Midpoint"), ("manual", "Manual")]:
            self.center_combo.addItem(text, value)
        self.center_combo.setToolTip("Orthocenter: where the altitudes of the 3 vanishing points meet; "
                                     "the only choice with 3.\nMidpoint: the canvas center (1 or 2).\n"
                                     "Manual: a point added to the guides, dragged like them (1 or 2).")
        self.center_combo.activated.connect(self.set_center_mode)
        row.addWidget(self.center_combo)
        layout.addLayout(row)
        self.reset_guides_button = QPushButton("Reset guides")
        self.reset_guides_button.setToolTip("Draws every guide again from the values Persp. Match was opened with.")
        self.reset_guides_button.clicked.connect(self.reset_guides)
        layout.addWidget(self.reset_guides_button)
        self.match_status = QLabel("")
        self.match_status.setWordWrap(True)
        self.match_status.setAlignment(Qt.AlignLeft | Qt.AlignTop)
        # Two lines kept: a short message does not move the buttons.
        self.match_status.setMinimumHeight(2 * self.match_status.fontMetrics().lineSpacing())
        layout.addWidget(self.match_status)
        row = QHBoxLayout()
        row.setSpacing(ITEM_GAP_PX)
        self.match_button = QPushButton("✓")
        self.match_button.setToolTip("Validate: draws the grid from the guides. The guides are kept for "
                                     "later edits.")
        self.match_button.clicked.connect(self.perspective_match)
        cancel = QPushButton("✕")
        cancel.setToolTip("Cancel: the grid, its values and the guides back as they were.")
        cancel.clicked.connect(self.cancel_match)
        row.addWidget(self.match_button)
        row.addWidget(cancel)
        layout.addLayout(row)
        return page

    # Values

    def film_frame(self, axis):
        diagonal = math.hypot(self.canvas["width"], self.canvas["height"])
        if not diagonal:
            return FULL_FRAME_DIAGONAL_MM
        return 2 * self.canvas_unit(axis, False) * FULL_FRAME_DIAGONAL_MM / diagonal

    def canvas_unit(self, axis, is_rounded=True):
        if axis == "h":
            return self.canvas["width"] / 2.0
        if axis == "v":
            return self.canvas["height"] / 2.0
        half = math.hypot(self.canvas["width"], self.canvas["height"]) / 2.0
        return round(half) if is_rounded else half

    def curvature_percent(self):
        return self.fields["curvature"].number()

    def fov_to_focal(self):
        """The same focal distance R whatever the curvature: frame / 2 g_k(FoV/2)."""
        degrees = self.fields["fov"].number()
        if degrees <= 0:
            self.fields["fLength"].setText("∞")
            return
        radial = curvature.radial(self.curvature_percent(), math.radians(degrees) / 2)
        self.fields["fLength"].set_number(self.film_frame(self.axis) / (2 * radial))

    def focal_to_fov(self):
        millimetres = max(first_number(self.fields["fLength"].text(), 1.0), 1e-6)
        radians = 2 * curvature.radial_inverse(self.curvature_percent(),
                                               self.film_frame(self.axis) / (2 * millimetres))
        self.fields["fov"].set_number(self.fields["fov"].bounded(math.degrees(radians)))

    def apply_curvature(self):
        """The field of view kept within what this curvature shows (past
        180° from 50 %); the focal length follows."""
        fov = self.fields["fov"]
        fov.maximum = curvature.max_fov_degrees(self.curvature_percent())
        if fov.number() > fov.maximum:
            fov.set_number(fov.maximum)
        self.fov_to_focal()

    def interpret(self, name):
        """A typed value read as the CEP panel reads it: px or % for the
        center, rad for angles, an even count for subdivisions."""
        field = self.fields[name]
        text = field.text()
        if name in ("cvx", "cvy"):
            side, is_up = (self.canvas["width"], False) if name == "cvx" else (self.canvas["height"], True)
            pixel = PIXEL_VALUE.match(text)
            if pixel:
                self.center_px[name[-1]] = round(float(pixel.group(1)))
                field.set_number(centered_from_px(self.center_px[name[-1]], side, is_up))
                self.center_shown[name[-1]] = field.text()
                return
            field.set_number(first_number(text))
            return
        radian = RADIAN_VALUE.match(text)
        if radian and name in ("fov", "rx", "ry", "rz"):
            field.set_number(field.bounded(math.degrees(float(radian.group(1)))))
            return
        if name == "density":
            count = first_number(text, DEFAULT_RAY_COUNT)
            field.set_number(2 * round(field.bounded(count) / 2))
            return
        field.set_number(field.bounded(first_number(text, DEFAULT_FOV_DEG if name == "fov" else 0)))

    def store_center(self, key):
        """The px value is re-read only when the field changed: an unchanged
        rounded % never moves the center of vision."""
        field = self.fields["cv" + key]
        if field.text() != self.center_shown[key]:
            side, is_up = (self.canvas["width"], False) if key == "x" else (self.canvas["height"], True)
            self.center_px[key] = round(px_from_centered(field.number(), side, is_up))
            self.center_shown[key] = field.text()

    def show_center(self, key):
        side, is_up = (self.canvas["width"], False) if key == "x" else (self.canvas["height"], True)
        self.fields["cv" + key].set_number(centered_from_px(self.center_px[key], side, is_up))
        self.center_shown[key] = self.fields["cv" + key].text()

    def sync_vars(self):
        self.store_center("x")
        self.store_center("y")
        fov = self.fields["fov"].number()
        rotation = {axis: self.fields["r" + axis].number() for axis in "xyz"}
        self.call("receiveVars", {
            "cvx": self.center_px["x"], "cvy": self.center_px["y"],
            "fovDeg": fov, "fovRad": math.radians(fov), "fovAxis": self.axis,
            "fLengthMm": first_number(self.fields["fLength"].text()),
            "rxDeg": rotation["x"], "rxRad": math.radians(rotation["x"]),
            "ryDeg": rotation["y"], "ryRad": math.radians(rotation["y"]),
            "rzDeg": rotation["z"], "rzRad": math.radians(rotation["z"]),
            "curvature": self.curvature_percent(),
        })

    def display_camera(self, values):
        camera = dict(zip(CAMERA_FIELDS, values if isinstance(values, list) else str(values).split(",")))
        self.center_px = {"x": round(float(camera["cvx"])), "y": round(float(camera["cvy"]))}
        self.canvas = {"width": int(float(camera["width"])), "height": int(float(camera["height"]))}
        self.set_axis(camera["axis"])
        self.show_center("x")
        self.show_center("y")
        self.fields["curvature"].set_number(first_number(str(camera.get("curvature", 0))))
        self.apply_curvature()
        self.fields["fov"].set_number(float(camera["fov"]))
        self.fov_to_focal()
        for axis in "xyz":
            self.fields["r" + axis].set_number(float(camera["r" + axis]))

    def set_axis(self, axis):
        self.axis = axis if axis in AXES else "h"
        self.axis_button.setIcon(icon(AXIS_ICONS[self.axis], self.icon_color()))
        self.axis_button.setToolTip("Field of view measured on the %s. Click for the next axis: "
                                    "width, height, diagonal.\nThe grid stays; type a value to change it."
                                    % AXIS_NAMES[self.axis])

    def cycle_axis(self):
        """The grid stays: the focal distance kept, the field of view shown
        for the new axis."""
        degrees = self.fields["fov"].number()
        percent = self.curvature_percent()
        radius = self.canvas_unit(self.axis) / curvature.radial(percent, math.radians(max(degrees, 1e-6)) / 2)
        self.set_axis(AXES[(AXES.index(self.axis) + 1) % len(AXES)])
        self.fields["fov"].set_number(self.fields["fov"].bounded(math.degrees(
            2 * curvature.radial_inverse(percent, self.canvas_unit(self.axis) / radius))))
        self.fov_to_focal()
        self.sync_vars()

    def reset_fields(self, names):
        if any(not self.fields[name].isEnabled() for name in names):
            return
        for name in names:
            if name in ("cvx", "cvy", "rx", "ry", "rz", "curvature"):
                self.fields[name].set_number(0)
                if name == "curvature":
                    self.apply_curvature()
            elif name == "fov":
                self.fields[name].set_number(DEFAULT_FOV_DEG)
                self.fov_to_focal()
            elif name == "density":
                self.fields[name].set_number(DEFAULT_RAY_COUNT)
        if "density" in names:
            self.update_density()
        else:
            self.commit()

    def on_scrub(self, name):
        def scrubbed():
            if name == "fov":
                self.fov_to_focal()
            elif name == "fLength":
                self.focal_to_fov()
            elif name == "curvature":
                self.apply_curvature()
            self.draft()
        return scrubbed

    def on_fire(self, name):
        def fired():
            if self.fields[name].hasFocus() and not self.fields[name].is_scrubbing:
                self.fields[name].clearFocus()
            if name != "fLength":
                self.interpret(name)
            if name == "fov":
                self.fov_to_focal()
            elif name == "fLength":
                self.focal_to_fov()
            elif name == "curvature":
                self.apply_curvature()
            self.commit()
        return fired

    def on_drag_turn(self, rx, ry, rz):
        for name, value in [("rx", rx), ("ry", ry), ("rz", rz)]:
            if value is not None:
                self.fields[name].set_number(value)
        self.draft()

    # Redraws: one at a time, drafts coalesced, a full redraw never replaced

    def redraw(self, kind):
        if self.is_redrawing or self.redraw_timer.isActive():
            if self.pending_redraw != "update":
                self.pending_redraw = kind
            return
        self.is_redrawing = True
        if self.is_match_open:
            self.solve_again()
        else:
            self.sync_vars()
            self.call(kind)
            self.set_grid_hidden(False)
        self.is_redrawing = False
        self.redraw_timer.start(DRAFT_GAP_MS if kind != "update" else 0)

    def send_pending(self):
        kind, self.pending_redraw = self.pending_redraw, None
        if kind:
            self.redraw(kind)

    def flush_redraw(self):
        """The redraw waiting its turn, now: Persp. Match opens or ends on
        the values shown."""
        self.redraw_timer.stop()
        self.send_pending()
        self.redraw_timer.stop()

    def commit(self):
        """The full grid (named apart from QWidget.update, the repaint)."""
        self.redraw("update")

    def draft(self):
        self.redraw("draft")

    def send_density(self):
        self.call("setRayCount", int(self.fields["density"].number()))

    def load_density(self):
        stored = krita().readSetting(SETTINGS_GROUP, "density", str(DEFAULT_RAY_COUNT))
        self.fields["density"].set_number(2 * round(self.fields["density"].bounded(
            first_number(stored, DEFAULT_RAY_COUNT)) / 2))

    def draft_density(self):
        self.send_density()
        self.redraw("draftDensity")

    def update_density_setting(self):
        """The count shown, for the next grid and the next session."""
        self.send_density()
        krita().writeSetting(SETTINGS_GROUP, "density", str(int(self.fields["density"].number())))

    def update_density(self):
        self.interpret("density")
        self.update_density_setting()
        self.commit()

    # Grid buttons

    def show_for_grid(self, is_grid):
        self.is_grid = is_grid
        self.generate_button.setVisible(not is_grid)
        self.drag_grab.setVisible(is_grid)
        self.show_grid_bar()
        if not is_grid:
            self.set_grid_hidden(False)

    def show_grid_bar(self):
        self.grid_bar.setVisible(self.is_grid and not self.is_match_open)

    def set_grid_hidden(self, is_hidden):
        self.is_grid_hidden = is_hidden
        self.visibility_button.setIcon(icon("invisible" if is_hidden else "visible", self.icon_color(),
                                            GRID_ICON_SIZE))
        self.visibility_button.setToolTip("Grid hidden: click to show it." if is_hidden else
                                          "Grid shown: click to hide it.")

    def generate(self):
        self.send_density()
        self.sync_vars()
        self.call("construct")
        _answer, events = self.call("gridCheck")
        if self.event_data(events, "gridExists"):
            self.show_for_grid(True)

    # Their shortcuts work while Persp. Match is open, their buttons do not:
    # showing the grid would hide the guides.

    def toggle_visibility(self):
        if not self.is_grid or self.is_match_open:
            return
        self.call("revealGrid" if self.is_grid_hidden else "hideGrid")
        self.set_grid_hidden(not self.is_grid_hidden)

    def print_grid(self):
        if not self.is_grid or self.is_match_open:
            return
        self.call("printGrid")
        self.set_grid_hidden(True)

    def delete_grid(self):
        answer = QMessageBox.question(self, "Gridz", "Deleting the grid resets all values to their default.")
        if answer != QMessageBox.Yes:
            return
        self.call("deleteGrid")
        self.show_for_grid(False)
        self.init_gridz()

    # Per document: the active document read again, its state kept

    def document_state(self):
        return self.document_states.setdefault(self.document_id, {})

    def save_document_state(self):
        if self.document_id is None:
            return
        state = self.document_state()
        state["locks"] = dict(self.own_locks)
        state["axis"] = self.axis
        state["hidden"] = self.is_grid_hidden

    def load_document_state(self):
        state = self.document_state()
        for key, button in self.locks.items():
            button.setChecked(state.get("locks", {}).get(key, False))
        self.set_axis(state.get("axis", "h"))
        self.set_grid_hidden(state.get("hidden", False))

    def init_gridz(self):
        """On load and on each document switch: the grid read back, or the
        defaults for this canvas."""
        if self.is_match_open:
            self.stop_live()
            self.leave_match()
        if self.engine.native.document() is None:
            self.document_id = None
            self.setEnabled(False)
            return
        self.setEnabled(True)
        self.engine.native.stow_match()
        _answer, events = self.call("gridCheck")
        is_grid = bool(self.event_data(events, "gridExists"))
        _answer, events = self.call("sendDocId")
        self.document_id = self.event_data(events, "docId")
        self.load_document_state()
        self.send_density()
        self.show_for_grid(is_grid)
        if is_grid:
            self.call("setFovAxis", self.axis)
            _answer, events = self.call("fetchFromPath")
            camera = self.event_data(events, "varArray")
            if camera:
                self.display_camera(camera)
            return
        _answer, events = self.call("getCanvas")
        size = self.event_data(events, "canvasArray") or [0, 0]
        self.canvas = {"width": int(size[0]), "height": int(size[1])}
        self.set_defaults()

    def set_defaults(self):
        self.center_px = {"x": round(self.canvas["width"] / 2), "y": round(self.canvas["height"] / 2)}
        self.show_center("x")
        self.show_center("y")
        self.set_axis("h")
        self.fields["curvature"].set_number(0)
        self.apply_curvature()
        self.fields["fov"].set_number(DEFAULT_FOV_DEG)
        self.fov_to_focal()
        for axis in "xyz":
            self.fields["r" + axis].set_number(0)
        self.sync_vars()

    def watch_document(self):
        """Polled: a document switch reads the grid again; a new canvas size
        (crop, resize, rotation: Krita moved the grid) is followed once seen
        twice, after Krita moved the shapes."""
        document = self.engine.native.document()
        document_id = None if document is None else document.rootNode().uniqueId().toString()
        if document_id != self.document_id:
            self.save_document_state()
            self.init_gridz()
            return
        if document is None or not self.is_grid or self.is_redrawing:
            return
        size = (document.width(), document.height())
        if size == (self.canvas["width"], self.canvas["height"]):
            self.pending_frame = None
            return
        if self.pending_frame != size:
            self.pending_frame = size
            return
        self.pending_frame = None
        self.follow_frame()

    def follow_frame(self):
        change = self.engine.native.frame_change(self.canvas)
        document = self.engine.native.document()
        if change is None:
            self.canvas = {"width": document.width(), "height": document.height()}
            return
        answer, _events = self.call("reframe", change[0], change[1])
        if answer:
            self.display_camera(answer)
            if self.is_match_open:
                # Cancel goes back to the grid as it is on the new canvas.
                self.before_match["values"] = self.shown_values()
        else:
            self.canvas = {"width": document.width(), "height": document.height()}

    # Persp. Match

    def show_match(self, is_open):
        """The match controls in the place of the grid buttons, or back, and
        the docker as short as before."""
        if is_open and not self.is_match_open:
            self.heights_before = column_heights(self)
        self.is_match_open = is_open
        self.match_toggle.setChecked(is_open)
        # Hidden first: both shown would stretch the docker for a moment.
        (self.grid_controls if is_open else self.match_controls).hide()
        self.show_grid_bar()
        (self.match_controls if is_open else self.grid_controls).show()
        self.refresh_fields()
        if not is_open:
            # Once Qt has laid out the shorter panel: until then the docker
            # cannot be made shorter than the match controls.
            QTimer.singleShot(0, self.restore_height)

    def restore_height(self):
        if not self.is_match_open:
            shrink_back(self.heights_before)
            self.heights_before = []

    def leave_match(self):
        """Closed, whatever the way: the user's tool back, no redraw left."""
        self.redraw_timer.stop()
        self.pending_redraw = None
        self.show_match(False)
        self.before_match = None
        self.call("restoreTool")
        self.call("forgetTool")

    def shown_values(self):
        """The settings as shown, for show_values."""
        return {"texts": {name: field.text() for name, field in self.fields.items()}, "axis": self.axis,
                "centerPx": dict(self.center_px), "centerShown": dict(self.center_shown)}

    def show_values(self, values):
        self.set_axis(values["axis"])
        self.fields["curvature"].setText(values["texts"]["curvature"])
        self.apply_curvature()
        self.show_texts(values["texts"])
        self.center_px = dict(values["centerPx"])
        self.center_shown = dict(values["centerShown"])

    def show_match_choices(self):
        for number, (name, state, reset) in enumerate(self.vp_rows):
            for widget in (name, state, reset):
                widget.setVisible(number < self.match_count)
        self.vp_count.setCurrentIndex(self.match_count - 1)
        model = self.center_combo.model()
        for index in range(self.center_combo.count()):
            is_ortho = self.center_combo.itemData(index) == "orthocenter"
            model.item(index).setEnabled(is_ortho == (self.match_count == 3))
        self.center_combo.setCurrentIndex(self.center_combo.findData(self.center_mode))

    def show_vp_states(self, states, is_solved=False):
        is_valid = True
        for number, (_name, label, _reset) in enumerate(self.vp_rows):
            state = states[number] if number < len(states) else ""
            label.setText(VP_STATE_TEXT.get(state, ""))
            is_valid = is_valid and state not in ("lost", "parallel")
        self.match_button.setEnabled(is_valid and is_solved)

    @staticmethod
    def read_match_answer(text):
        parts = (str(text or "").split("|") + ["", "", "", ""])[:4]
        return {"states": parts[0].split(",") if parts[0] else None, "message": parts[1],
                "camera": parts[2], "note": parts[3]}

    def show_match_answer(self, answer):
        if answer["states"]:
            self.show_vp_states(answer["states"], answer["camera"] != "")
        if answer["states"] or answer["note"]:
            problem = INVALID_TEXT + " · " + answer["message"] if answer["message"] else ""
            self.match_status.setText(" ".join(part for part in (problem, answer["note"]) if part) or
                                      self.match_note)
        if answer["camera"]:
            self.display_camera(answer["camera"])

    def poll_guides(self):
        if not self.is_match_open:
            return
        if not self.engine.native.has_guides():
            self.show_vp_states([])
            self.match_status.setText(NO_GUIDES_TEXT)
            return
        answer, _events = self.call("matchPreview", self.center_mode)
        if answer:
            self.show_match_answer(self.read_match_answer(answer))

    def solve_again(self):
        """A value the guides do not solve was changed: they are solved with
        it, the preview drawn again (Subdivisions too). It stays as typed (the
        answer's focal length is recomputed from a rounded field of view)."""
        typed = self.typed_texts()
        self.sync_vars()
        # Same mode: only makes the next preview solve the guides again.
        self.call("setMatchCenter", self.center_mode)
        self.poll_guides()
        self.show_texts(typed)

    def typed_texts(self):
        """The fields the guides do not solve, as shown."""
        solved = SOLVED_FIELDS[self.match_count]
        return {name: field.text() for name, field in self.fields.items() if name not in solved}

    def show_texts(self, texts):
        for name, text in texts.items():
            self.fields[name].setText(text)

    def start_live(self):
        self.call("liveStart")
        self.match_timer.start()
        self.poll_guides()

    def stop_live(self, is_for_match=False):
        if not self.match_timer.isActive():
            return
        self.match_timer.stop()
        if not is_for_match:
            self.call("liveStop")

    def show_guides(self):
        self.show_match_choices()
        self.show_vp_states([])
        self.call("showGuides", self.match_count, self.center_mode)
        self.engine.native.edit_shown_path()
        self.start_live()

    def open_match(self):
        self.match_toggle.setChecked(True)
        if self.is_match_open:
            # Clicked again after another tool or layer was picked.
            self.engine.native.edit_shown_path()
            return
        if self.engine.native.document() is None:
            self.match_toggle.setChecked(False)
            return
        self.flush_redraw()
        self.before_match = {
            "values": self.shown_values(), "isHidden": self.is_grid_hidden,
            "guides": self.engine.native.kept_guides(),
            "count": self.match_count, "centerMode": self.center_mode,
        }
        self.show_match(True)
        self.set_grid_hidden(True)
        self.sync_vars()
        # On a curved grid the guides follow it at Curvature 0 %, and so
        # will the grid Validate draws: said while nothing else is.
        self.match_note = CURVED_MATCH_NOTE if curvature.is_curved(self.curvature_percent()) else ""
        self.match_status.setText(self.match_note)
        self.show_guides()

    def set_match_count(self, index):
        count = index + 1
        if count == self.match_count or not self.is_match_open:
            self.show_match_choices()
            return
        self.match_count = count
        if count == 3:
            self.center_mode = "orthocenter"
        elif self.center_mode == "orthocenter":
            self.center_mode = "canvas"
        self.stop_live()
        self.refresh_fields()
        self.show_guides()

    def set_center_mode(self, index):
        mode = self.center_combo.itemData(index)
        if not self.center_combo.model().item(index).isEnabled() or not self.is_match_open:
            self.show_match_choices()
            return
        self.center_mode = mode
        self.show_match_choices()
        self.match_status.setText(self.match_note)
        self.call("setMatchCenter", mode)
        self.engine.native.edit_shown_path()
        self.poll_guides()

    def seed_from_opening(self):
        """The host seeds guides from the last camera it knows, the solved
        one: given back the one Persp. Match was opened with, or a bad match
        would be seeded from itself."""
        density = self.fields["density"].text()
        self.show_values(self.before_match["values"])
        self.show_texts({"density": density})
        self.sync_vars()

    def reset_guide(self, index):
        """One pair drawn again; the others, the axis and the values typed
        since are kept."""
        if not self.is_match_open:
            return
        if not self.engine.native.has_guides():
            self.reset_guides()
            return
        axis, typed = self.axis, self.typed_texts()
        self.seed_from_opening()
        self.call("resetGuide", index)
        self.set_axis(axis)
        self.call("setFovAxis", axis)
        if self.match_count == 1:
            # Typed on the straight grid the guides solve.
            self.fields["curvature"].set_number(0)
            self.apply_curvature()
            self.show_texts(typed)
            self.sync_vars()
        self.engine.native.edit_shown_path()
        self.poll_guides()

    def reset_guides(self):
        """Every guide drawn again, whatever happened to the others."""
        if not self.is_match_open:
            return
        self.stop_live(True)
        self.seed_from_opening()
        self.call("cancelMatch")
        self.match_status.setText(self.match_note)
        self.show_guides()

    def cancel_match(self):
        """The grid, the values and the guides as they were on opening."""
        if not self.is_match_open:
            return
        before = self.before_match
        self.stop_live(True)
        self.call("cancelMatch")
        self.engine.native.restore_guides(before["guides"])
        self.leave_match()
        self.match_count, self.center_mode = before["count"], before["centerMode"]
        self.show_values(before["values"])
        self.update_density_setting()
        self.sync_vars()
        self.set_grid_hidden(before["isHidden"])
        if self.is_grid and not before["isHidden"]:
            self.call("revealGrid")

    def perspective_match(self):
        self.flush_redraw()
        self.stop_live(True)
        self.match_status.setText(self.match_note)
        answer = self.read_match_answer(self.call("perspectiveMatch", self.center_mode)[0])
        if not answer["camera"]:
            self.show_match_answer(answer)
            self.start_live()
            return
        self.leave_match()
        self.call("revealGrid")
        self.set_grid_hidden(False)
        self.show_for_grid(True)
        self.display_camera(answer["camera"])
