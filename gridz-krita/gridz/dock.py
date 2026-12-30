"""The height of the docker around the panel. A dock grows when its content
needs more room, taking it from the docks above and below, but Qt never gives
that room back: whoever makes the content taller for a while does."""
from PyQt5.QtCore import Qt
from PyQt5.QtWidgets import QDockWidget, QMainWindow


def dock_of(widget):
    """The dock widget holding widget, or None (a panel on its own)."""
    while widget is not None and not isinstance(widget, QDockWidget):
        widget = widget.parentWidget()
    return widget


def is_in_column(dock, other):
    """Both on screen, one above the other. Docks tabbed behind another one
    are not on screen."""
    return other.isVisible() and not other.isFloating() and not other.visibleRegion().isEmpty() \
        and other.x() < dock.x() + dock.width() and dock.x() < other.x() + other.width()


def column_heights(widget):
    """[(dock, height)] of the dock holding widget, first, then of the docks
    above and below it."""
    dock = dock_of(widget)
    if dock is None:
        return []
    heights = [(dock, dock.height())]
    window = dock.parentWidget()
    if dock.isFloating() or not isinstance(window, QMainWindow):
        return heights
    area = window.dockWidgetArea(dock)
    others = window.findChildren(QDockWidget, options=Qt.FindDirectChildrenOnly)
    return heights + [(other, other.height()) for other in others
                      if other is not dock and window.dockWidgetArea(other) == area and is_in_column(dock, other)]


def shrink_back(heights):
    """The column as column_heights read it, if its first dock is taller
    since; as short as its content allows when that needs more now."""
    if not heights or heights[0][0].height() <= heights[0][1]:
        return
    dock, height = heights[0]
    window = dock.parentWidget()
    if dock.isFloating():
        dock.resize(dock.width(), height)
    elif isinstance(window, QMainWindow):
        kept = [(other, size) for other, size in heights if other.isVisible() and not other.isFloating()]
        window.resizeDocks([other for other, _size in kept], [size for _other, size in kept], Qt.Vertical)
