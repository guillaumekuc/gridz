"""The docker's own widgets, from the CEP panel: number fields that scrub
(js/numInput.js) and the Drag grab button with its roll ring (js/dragGrab.js,
maths in docs/06-grab-drag.md)."""
import math
import re

from PyQt5.QtCore import QEvent, QPointF, QRectF, QSize, Qt, pyqtSignal
from PyQt5.QtGui import QColor, QPainter, QPalette, QPen
from PyQt5.QtWidgets import QLineEdit, QSizePolicy, QWidget

from .icons import pixmap

PIXEL_VALUE = re.compile(r"^\s*([-+]?\d+(?:\.\d+)?)\s*px\s*$")
RADIAN_VALUE = re.compile(r"^\s*([-+]?\d+(?:\.\d+)?)\s*rad\s*$")
NUMBER = re.compile(r"[-+]?\d+(?:\.\d+)?")
# Mouse travel before a press becomes a scrub (a click selects the text).
SCRUB_THRESHOLD_PX = 3
FIELD_HEIGHT = 24
# Rounded corners by place in a group (top left, top right, bottom right,
# bottom left), as the UXP panel's .numField: square where two fields touch.
FIELD_CORNERS = {
    "single": "5px 5px 5px 5px",
    "top": "5px 5px 0px 0px",
    "mid": "0px 0px 0px 0px",
    "bot": "0px 0px 5px 5px",
}
FIELD_STYLE = """
NumField {
    background: %(base)s; color: %(text)s; border: 1px solid %(line)s; padding: 0px 2px;
    border-top-left-radius: %(topLeft)s; border-top-right-radius: %(topRight)s;
    border-bottom-right-radius: %(botRight)s; border-bottom-left-radius: %(botLeft)s;
}
NumField:hover, NumField:focus { border-color: %(accent)s; }
NumField:disabled { background: transparent; color: %(off)s; border-color: %(line)s; }
NumField[solved="true"]:disabled { color: %(text)s; border-color: transparent; }
"""


def first_number(text, default=0.0):
    found = NUMBER.search(text or "")
    return float(found.group(0)) if found else default


def wrap_degrees(degrees):
    """Back into [-180, 180)."""
    return ((degrees + 180.0) % 360.0 + 360.0) % 360.0 - 180.0


class NumField(QLineEdit):
    """A value with a unit, typed (px, rad and mm read too, see the docker) or
    scrubbed by dragging sideways: `scrubbed` while the mouse moves, `fired`
    when the user is done (release after a scrub, Enter, focus out). The
    cursor says drag (horizontal arrows) until the user types in the field.
    `place` in a group of touching fields: see FIELD_CORNERS. Solved: its
    value follows the Persp. Match guides, plain text without a box (the
    docker disables it too). Signed: a value above 0 shows its +."""

    scrubbed = pyqtSignal()
    fired = pyqtSignal()

    def __init__(self, unit="", minimum=None, maximum=None, step=1, is_wrapping=False, is_signed=False,
                 parent=None):
        super().__init__(parent)
        self.unit = unit
        self.is_signed = is_signed
        self.minimum = minimum
        self.maximum = maximum
        self.step = step
        self.is_wrapping = is_wrapping
        self.press = None
        self.is_scrubbing = False
        self.place = "single"
        self.setAlignment(Qt.AlignCenter)
        self.setMinimumWidth(56)
        self.setMinimumHeight(FIELD_HEIGHT)
        # Fills its row, so the fields of a group touch.
        self.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Preferred)
        self.show_typing(False)
        self.editingFinished.connect(self.fired)

    def restyle(self, palette):
        """In the theme's colours, the docker's palette; called again when the
        theme changes."""
        text = palette.color(QPalette.Active, QPalette.Text)
        corners = FIELD_CORNERS[self.place].split()
        self.setStyleSheet(FIELD_STYLE % {
            "base": palette.color(QPalette.Active, QPalette.Base).name(),
            "text": text.name(),
            "line": "rgba(%d, %d, %d, 60)" % (text.red(), text.green(), text.blue()),
            "accent": palette.color(QPalette.Active, QPalette.Highlight).name(),
            "off": palette.color(QPalette.Disabled, QPalette.Text).name(),
            "topLeft": corners[0], "topRight": corners[1], "botRight": corners[2], "botLeft": corners[3],
        })

    def set_solved(self, is_solved):
        if bool(self.property("solved")) == is_solved:
            return
        self.setProperty("solved", is_solved)
        # A style sheet reads a property again only when polished again.
        self.style().unpolish(self)
        self.style().polish(self)

    def show_typing(self, is_typing):
        self.setCursor(Qt.IBeamCursor if is_typing else Qt.SizeHorCursor)

    def focusInEvent(self, event):
        super().focusInEvent(event)
        # A mouse press may become a scrub: mouseReleaseEvent settles it.
        self.show_typing(event.reason() != Qt.MouseFocusReason)

    def focusOutEvent(self, event):
        super().focusOutEvent(event)
        # The field's own context menu (copy, paste) leaves it typing.
        if event.reason() != Qt.PopupFocusReason:
            self.show_typing(False)

    def changeEvent(self, event):
        super().changeEvent(event)
        if event.type() == QEvent.EnabledChange:
            if self.isEnabled():
                self.show_typing(False)
            else:
                self.setCursor(Qt.ArrowCursor)

    def number(self):
        return first_number(self.text())

    def set_number(self, value):
        whole = round(value)
        sign = "+" if self.is_signed and whole > 0 else ""
        self.setText("%s%d%s" % (sign, whole, self.unit))

    def bounded(self, value):
        if self.is_wrapping and self.minimum is not None and self.maximum is not None:
            span = self.maximum - self.minimum
            while value > self.maximum:
                value -= span
            while value < self.minimum:
                value += span
            return value
        if self.maximum is not None:
            value = min(self.maximum, value)
        if self.minimum is not None:
            value = max(self.minimum, value)
        return value

    def mousePressEvent(self, event):
        if event.button() == Qt.LeftButton and self.isEnabled():
            self.press = (event.globalPos().x(), self.number())
            self.is_scrubbing = False
        super().mousePressEvent(event)

    def mouseMoveEvent(self, event):
        if self.press is None:
            super().mouseMoveEvent(event)
            return
        moved = event.globalPos().x() - self.press[0]
        if not self.is_scrubbing and abs(moved) < SCRUB_THRESHOLD_PX:
            return
        if not self.is_scrubbing:
            self.is_scrubbing = True
            self.show_typing(False)
        before = self.text()
        self.set_number(self.bounded(self.press[1] + moved * self.step))
        if self.text() != before:
            self.scrubbed.emit()

    def mouseReleaseEvent(self, event):
        was_scrubbing = self.is_scrubbing
        self.press = None
        self.is_scrubbing = False
        super().mouseReleaseEvent(event)
        if was_scrubbing:
            self.clearFocus()
            self.fired.emit()
        else:
            self.selectAll()
            self.show_typing(True)


class Bracket(QWidget):
    """The UXP panel's bracket joining rows: a thin line down the rows with
    a tick at each end, toward them (is_left: the rows are on its right)."""

    TICK = 4

    def __init__(self, is_left=True, parent=None):
        super().__init__(parent)
        self.is_left = is_left
        self.setFixedWidth(self.TICK + 4)

    def paintEvent(self, _event):
        painter = QPainter(self)
        color = self.palette().color(self.foregroundRole())
        color.setAlpha(140)
        painter.setPen(QPen(color, 1))
        top, bottom = 4, self.height() - 5
        line_x = 2 if self.is_left else self.width() - 3
        tick_x = line_x + self.TICK if self.is_left else line_x - self.TICK
        painter.drawLine(line_x, top, line_x, bottom)
        painter.drawLine(line_x, top, tick_x, top)
        painter.drawLine(line_x, bottom, tick_x, bottom)
        painter.end()


class DragGrab(QWidget):
    """Round button inside a ring. Center: press and drag, along the horizon
    turns ry, across it rx (DEGREES_PER_PX each, Shift finer). Ring: the angle
    the mouse turns around the center turns rz. `turned(rx, ry, rz)` while
    dragging (degrees, None for unchanged), `released()` after a move.
    The part under the mouse is highlighted, more while it is pressed. The
    hand on the button and the open/closed hand cursor, as in the UXP panel.
    Takes the room the docker has left: a circle centred in it, from MIN_SIZE
    to MAX_SIZE across."""

    DEGREES_PER_PX = 0.25
    MIN_SIZE = 72
    MAX_SIZE = 200
    # Fractions of the circle's diameter.
    RING_WIDTH = 1 / 12
    BUTTON_SIZE = 0.5
    HAND_SIZE = 0.25
    HAND_MAX_PX = 32
    FINE_FACTOR = 0.2
    # Opacity (0-255) of each part: idle, under the mouse, pressed.
    RING_ALPHAS = {"idle": 90, "hover": 145, "pressed": 200}
    BUTTON_ALPHAS = {"idle": 60, "hover": 100, "pressed": 140}
    turned = pyqtSignal(object, object, object)
    released = pyqtSignal()

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMinimumSize(self.MIN_SIZE, self.MIN_SIZE)
        self.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Expanding)
        self.setToolTip("Center: press and drag, sideways turns Y, up and down turns X.\n"
                        "Ring: drag around it to roll (Z).\nShift: finer.")
        self.start = None
        self.hovered = None
        # Moves without a button pressed, for the highlight.
        self.setMouseTracking(True)
        self.read_rotation = lambda: (0, 0, 0)
        self.read_locks = lambda: (False, False, False)
        self.hand = None

    def sizeHint(self):
        return QSize(self.MIN_SIZE, self.MIN_SIZE)

    def center(self):
        return QPointF(self.width() / 2.0, self.height() / 2.0)

    def diameter(self):
        return min(self.width(), self.height(), self.MAX_SIZE)

    def from_center(self, point):
        offset = point - self.center()
        return math.hypot(offset.x(), offset.y())

    def is_on_ring(self, point):
        return self.from_center(point) > self.diameter() * 0.3

    def circle(self, size):
        """The square around a centred circle of this diameter."""
        center = self.center()
        return QRectF(center.x() - size / 2, center.y() - size / 2, size, size)

    def part_at(self, point):
        """What a press at `point` would drag: "ring", "button", or None
        (outside, or the ring with its roll locked)."""
        if self.from_center(point) > self.diameter() / 2:
            return None
        if not self.is_on_ring(point):
            return "button"
        return None if self.read_locks()[2] else "ring"

    def set_hovered(self, part):
        self.setCursor(Qt.OpenHandCursor if part else Qt.ArrowCursor)
        if part != self.hovered:
            self.hovered = part
            self.update()

    def part_state(self, part):
        if self.start is not None:
            return "pressed" if self.start["isRoll"] == (part == "ring") else "idle"
        return "hover" if self.hovered == part else "idle"

    def leaveEvent(self, event):
        super().leaveEvent(event)
        self.set_hovered(None)

    def paintEvent(self, _event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.Antialiasing)
        text = self.palette().color(self.foregroundRole())
        ring = QColor(text)
        ring.setAlpha(self.RING_ALPHAS[self.part_state("ring")])
        diameter = self.diameter()
        line = diameter * self.RING_WIDTH
        painter.setPen(QPen(ring, line))
        # The line is centred on its path: 2 px of air outside it.
        painter.drawEllipse(self.circle(diameter - line - 4))
        button = QColor(text)
        button.setAlpha(self.BUTTON_ALPHAS[self.part_state("button")])
        painter.setPen(Qt.NoPen)
        painter.setBrush(button)
        painter.drawEllipse(self.circle(diameter * self.BUTTON_SIZE))
        size = min(round(diameter * self.HAND_SIZE), self.HAND_MAX_PX)
        if self.hand is None or self.hand[0] != (text.rgba(), size):
            self.hand = ((text.rgba(), size), pixmap("grab", text, size))
        painter.drawPixmap(self.circle(size).topLeft(), self.hand[1])

    def mousePressEvent(self, event):
        if event.button() != Qt.LeftButton:
            return
        part = self.part_at(QPointF(event.pos()))
        if part is None:
            return
        is_roll = part == "ring"
        locks = self.read_locks()
        rx, ry, rz = self.read_rotation()
        self.start = {"isRoll": is_roll, "x": event.pos().x(), "y": event.pos().y(),
                      "last": QPointF(event.pos()), "turned": 0.0, "rx": rx, "ry": ry, "rz": rz,
                      "locks": locks, "shown": ""}
        self.setCursor(Qt.ClosedHandCursor)
        self.update()

    def mouseMoveEvent(self, event):
        if self.start is None:
            self.set_hovered(self.part_at(QPointF(event.pos())))
            return
        is_fine = bool(event.modifiers() & Qt.ShiftModifier)
        rate = self.FINE_FACTOR if is_fine else 1.0
        start = self.start
        if start["isRoll"]:
            mouse = QPointF(event.pos())
            start["turned"] += self.angle_step(start["last"], mouse)
            start["last"] = mouse
            roll = wrap_degrees(start["rz"] + start["turned"] * rate)
            shown = str(round(roll))
            if shown != start["shown"]:
                start["shown"] = shown
                self.turned.emit(None, None, roll)
            return
        rx, ry = self.rotation_after_drag(start, event.pos().x() - start["x"],
                                          event.pos().y() - start["y"], rate)
        shown = "%d,%d" % (round(rx), round(ry))
        if shown != start["shown"]:
            start["shown"] = shown
            self.turned.emit(rx, ry, None)

    def rotation_after_drag(self, start, delta_x, delta_y, rate):
        """Along the horizon (turned by rz) turns ry, across it rx."""
        step = self.DEGREES_PER_PX * rate
        roll = math.radians(start["rz"])
        along = delta_x * math.cos(roll) + delta_y * math.sin(roll)
        across = -delta_x * math.sin(roll) + delta_y * math.cos(roll)
        locks = start["locks"]
        return (start["rx"] if locks[0] else wrap_degrees(start["rx"] + step * across),
                start["ry"] if locks[1] else wrap_degrees(start["ry"] + step * along))

    def angle_step(self, before, after):
        center = self.center()
        first = math.atan2(before.y() - center.y(), before.x() - center.x())
        second = math.atan2(after.y() - center.y(), after.x() - center.x())
        return wrap_degrees(math.degrees(second - first))

    def mouseReleaseEvent(self, event):
        if self.start is None:
            return
        is_moved = self.start["shown"] != ""
        self.start = None
        self.set_hovered(self.part_at(QPointF(event.pos())))
        self.update()
        if is_moved:
            self.released.emit()
