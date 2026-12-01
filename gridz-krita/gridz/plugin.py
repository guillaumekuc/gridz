"""Gridz registered in Krita: the docker (Settings > Dockers > Gridz) and
two actions bindable to shortcuts (Tools > Scripts): show/hide the grid,
print it, like the CEP [Gridz] menu scripts."""
from krita import DockWidget, DockWidgetFactory, DockWidgetFactoryBase, Extension, Krita

from .panel import GridzPanel

DOCKER_ID = "gridz_docker"
# The open dockers (one per window): the actions drive the active window's.
dockers = []


class GridzDocker(DockWidget):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Gridz")
        self.panel = GridzPanel(self)
        self.setWidget(self.panel)
        dockers.append(self)

    def canvasChanged(self, canvas):
        """A view switch: the panel's own timer reads the new document."""
        self.panel.watch_document()


def active_panel():
    window = Krita.instance().activeWindow()
    for docker in dockers:
        if window is not None and docker.parent() is window.qwindow():
            return docker.panel
    return dockers[0].panel if dockers else None


class GridzExtension(Extension):
    def setup(self):
        pass

    def createActions(self, window):
        visibility = window.createAction("gridz_toggle_visibility", "Gridz: Show/Hide grid", "tools/scripts")
        visibility.triggered.connect(lambda: self.on_panel("toggle_visibility"))
        printing = window.createAction("gridz_print", "Gridz: Print grid", "tools/scripts")
        printing.triggered.connect(lambda: self.on_panel("print_grid"))

    @staticmethod
    def on_panel(method):
        panel = active_panel()
        if panel is not None:
            getattr(panel, method)()


def register():
    instance = Krita.instance()
    instance.addDockWidgetFactory(DockWidgetFactory(
        DOCKER_ID, DockWidgetFactoryBase.DockRight, GridzDocker))
    instance.addExtension(GridzExtension(instance))
