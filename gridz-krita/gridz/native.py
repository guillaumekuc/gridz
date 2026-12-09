"""Krita's side of the Gridz host: the `kritaNative` object the adapter
(src/krita.js, in host.js) calls from the QJSEngine, with JSON in and out.

Each Gridz path is a vector layer of its own, named like the Photoshop path
and holding one path shape, inside a group layer "Gridz" (made on first
draw, on top). A path is replaced by replacing its layer: Krita crashes
removing a shape once the image was cropped, never a layer. Coordinates
cross in pixels; Krita keeps points (1/72 in), so they are scaled by the
document's resolution here and the document itself is never resized.

The grid's rays and the Persp. Match preview are pixels instead: a locked
paint layer "<path> grid" under the path's layer, painted with QPainter
(Krita takes seconds to rasterize hundreds of vector rays on a large canvas).
The grid's vector layer keeps only its four handles (read back, followed
through crops and rotations, dragged by Grab); the preview has no vector
layer. Show, hide, remove and Print act on both.
"""
import json
import re

from PyQt5.QtCore import QObject, pyqtSlot
from PyQt5.QtWidgets import QToolButton

from . import paths, raster

GROUP_NAME = "Gridz"
GRID_NAME = "Gridz"
PRINT_OPACITY = round(255 * 0.30)
# Shown paths: the grid thin, the paths the user drags with Edit Shapes
# (guides, grab handles) bolder, the preview like the grid.
STYLES = {
    "grid": 'fill="none" stroke="#2e8bff" stroke-width="1"',
    "guides": 'fill="none" stroke="#ff7a1a" stroke-width="2"',
    "grab": 'fill="none" stroke="#ff3b30" stroke-width="2"',
}
USED_NUMBER = re.compile(r"Gridz (\d+) ")
MAX_PRINTED_LAYERS = 10000
EDIT_SHAPES_TOOL = "PathTool"
PIXEL_SUFFIX = " grid"
# Paths drawn as pixels: how many of their first sub paths stay vector, the
# rest painted. None: the leading one-node sub paths (the grid's handles,
# then a curved grid's lens; its rays have two nodes or more).
PAINTED_PATHS = {GRID_NAME: None, "preview [Gridz]": 0}
PIXEL_COLOR_SPACE = ("RGBA", "U8", "sRGB-elle-V2-srgbtrc.icc")


def style_for(name):
    if name.startswith("guides") or name.startswith("grab"):
        return STYLES["guides" if name.startswith("guides") else "grab"]
    return STYLES["grid"]


def krita():
    from krita import Krita  # Krita's own module: only inside Krita.
    return Krita.instance()


def absolute_matrix(shape):
    """The shape's transform to document points, as SVG's (a, b, c, d, e, f):
    its own and its layer's (crop offsets, image rotation and scale)."""
    transform = shape.absoluteTransformation()
    return (transform.m11(), transform.m12(), transform.m21(), transform.m22(),
            transform.dx(), transform.dy())


def walk(node):
    """Every node under node, depth first, in the layer stack's order."""
    for child in node.childNodes():
        yield child
        yield from walk(child)


def add_on_top(parent, node):
    children = parent.childNodes()
    parent.addChildNode(node, children[-1] if children else None)


class KritaNative(QObject):
    """Slots the adapter calls. events: what the host dispatched during the
    current call (the engine hands them to the panel after it)."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.events = []
        # Exact points of each path as last written, keyed by its layer, with
        # its SVG and absolute transform then: read back as they are while
        # both are unchanged (toSvg rounds coordinates; a crop or rotation
        # changes the transform).
        self.written = {}
        # Canvas size each paint layer was painted at, keyed by the layer.
        self.painted_sizes = {}
        # Paint layers of paths removed during the current host call, by
        # path name: hidden, removed at its end unless drawn again.
        self.spare_pixels = {}
        self.selected_tool = ""
        self.node_before_edit = None
        # The path last shown: the one Edit Shapes edits (guides, grab).
        self.shown_path = None

    # Document and layers

    def document(self):
        return krita().activeDocument()

    def pixels_per_point(self, document):
        return document.xRes() / 72.0, document.yRes() / 72.0

    def group(self, document, is_made=False):
        for node in document.rootNode().childNodes():
            if node.type() == "grouplayer" and node.name() == GROUP_NAME:
                return node
        if not is_made:
            return None
        group = document.createGroupLayer(GROUP_NAME)
        add_on_top(document.rootNode(), group)
        return group

    def path_layers(self):
        document = self.document()
        group = document and self.group(document)
        if group is None:
            return []
        return [node for node in group.childNodes() if node.type() == "vectorlayer"]

    def path_layer(self, name):
        for layer in self.path_layers():
            if layer.name() == name:
                return layer
        return None

    def pixel_layer(self, name):
        document = self.document()
        group = document and self.group(document)
        if group is None:
            return None
        if name in self.spare_pixels:
            return None
        for node in group.childNodes():
            if node.type() == "paintlayer" and node.name() == name + PIXEL_SUFFIX:
                return node
        return None

    def paint_pixels(self, document, group, name, point_lists, layer=None):
        """point_lists painted into layer, or into a new locked paint layer
        "<name> grid" on top of the group."""
        if layer is None:
            layer = document.createNode(name + PIXEL_SUFFIX, "paintlayer")
            if (layer.colorModel(), layer.colorDepth()) != PIXEL_COLOR_SPACE[:2]:
                layer.setColorSpace(*PIXEL_COLOR_SPACE)
            add_on_top(group, layer)
        width, height = document.width(), document.height()
        layer.setPixelData(raster.paint(point_lists, width, height), 0, 0, width, height)
        layer.setLocked(True)
        self.painted_sizes[layer.uniqueId().toString()] = (width, height)
        return layer

    def shape(self, name):
        layer = self.path_layer(name)
        shapes = [] if layer is None else layer.shapes()
        return shapes[0] if shapes else None

    # Slots

    @pyqtSlot(result=bool)
    def hasDocument(self):
        return self.document() is not None

    @pyqtSlot(result=str)
    def documentId(self):
        document = self.document()
        return "" if document is None else document.rootNode().uniqueId().toString()

    @pyqtSlot(result=str)
    def canvasSize(self):
        document = self.document()
        if document is None:
            return json.dumps({"width": 0, "height": 0})
        return json.dumps({"width": document.width(), "height": document.height()})

    @pyqtSlot(str, result=bool)
    def hasPath(self, name):
        return self.shape(name) is not None or self.pixel_layer(name) is not None

    @pyqtSlot(str, result=str)
    def readPath(self, name):
        layer = self.path_layer(name)
        shape = self.shape(name)
        if shape is None:
            pixels = self.pixel_layer(name)
            kept = pixels and self.written.get(pixels.uniqueId().toString())
            return json.dumps(kept[1]) if kept else ""
        svg, matrix = shape.toSvg(), absolute_matrix(shape)
        kept = self.written.get(layer.uniqueId().toString())
        if kept is not None and kept[0] == svg and kept[2] == matrix:
            return json.dumps(kept[1])
        scale_x, scale_y = self.pixels_per_point(self.document())
        return json.dumps(paths.read_svg_path(svg, scale_x, scale_y, matrix))

    @pyqtSlot(str, str)
    def writePath(self, name, point_lists_json):
        """A new layer named name holding the path, replacing any other, shown
        alone (as a new Photoshop path is the one shown). A painted path's
        pixels are repainted in place while the canvas keeps its size (adding
        and removing layers is most of a redraw's time)."""
        document = self.document()
        if document is None:
            return
        point_lists = json.loads(point_lists_json)
        group = self.group(document, is_made=True)
        exact = [[point if len(point) > 2 else point + point for point in points]
                 for points in point_lists]
        kept_vector = PAINTED_PATHS.get(name, len(point_lists))
        if kept_vector is None:
            kept_vector = next((index for index, points in enumerate(point_lists) if len(points) != 1),
                               len(point_lists))
        size = (document.width(), document.height())
        pixels = self.spare_pixels.pop(name, None) or self.pixel_layer(name)
        if pixels is not None and (kept_vector == len(point_lists) or
                                   self.painted_sizes.get(pixels.uniqueId().toString()) != size):
            self.remove_node(document, pixels)
            pixels = None
        self.remove_layers(name, pixels)
        if kept_vector < len(point_lists):
            pixels = self.paint_pixels(document, group, name, point_lists[kept_vector:], pixels)
            if kept_vector == 0:
                self.written[pixels.uniqueId().toString()] = (None, exact, None)
        if kept_vector:
            layer = document.createVectorLayer(name)
            add_on_top(group, layer)
            added = layer.addShapesFromSvg(paths.svg_document(
                name, point_lists[:kept_vector], size[0], size[1], style_for(name)))
            if added:
                self.written[layer.uniqueId().toString()] = (
                    added[0].toSvg(), exact, absolute_matrix(added[0]))
        self.show_only(name)
        document.refreshProjection()

    @pyqtSlot(str)
    def removePath(self, name):
        """The path's layers removed; its paint layer only hidden until the
        host call ends (finish_call), so a redraw (remove, then write)
        repaints it in place."""
        pixels = self.pixel_layer(name)
        if pixels is not None and name not in self.spare_pixels:
            self.written.pop(pixels.uniqueId().toString(), None)
            pixels.setVisible(False)
            self.spare_pixels[name] = pixels
            self.remove_layers(name, pixels)
            return
        self.remove_layers(name)

    def finish_call(self):
        """End of a host call: paint layers of removed paths not drawn again go."""
        spare, self.spare_pixels = self.spare_pixels, {}
        document = self.document()
        for layer in spare.values():
            self.remove_node(document, layer)

    def remove_node(self, document, layer):
        layer_id = layer.uniqueId()
        self.painted_sizes.pop(layer_id.toString(), None)
        self.written.pop(layer_id.toString(), None)
        active = document.activeNode()
        if active is not None and active.uniqueId() == layer_id:
            document.setActiveNode(self.group(document))
        layer.remove()

    def remove_layers(self, name, kept_pixels=None):
        """The path's layers removed, but kept_pixels (its paint layer, to be
        repainted). The active layer, if one of them, goes to the group."""
        document = self.document()
        layers = [self.path_layer(name)]
        if kept_pixels is None:
            layers.append(self.pixel_layer(name))
        layers = [layer for layer in layers if layer is not None]
        if not layers:
            return
        ids = [layer.uniqueId() for layer in layers]
        for layer_id in ids:
            self.written.pop(layer_id.toString(), None)
            self.painted_sizes.pop(layer_id.toString(), None)
        if self.node_before_edit is None:
            active = document.activeNode()
            if active is not None and active.uniqueId() in ids:
                document.setActiveNode(self.group(document))
        for layer in layers:
            layer.remove()

    def pixel_layers(self):
        document = self.document()
        group = document and self.group(document)
        if group is None:
            return []
        spare = [layer.uniqueId() for layer in self.spare_pixels.values()]
        return [node for node in group.childNodes()
                if node.type() == "paintlayer" and node.name().endswith(PIXEL_SUFFIX) and
                node.uniqueId() not in spare]

    def show_only(self, name):
        for layer in self.path_layers():
            layer.setVisible(layer.name() == name)
        for layer in self.pixel_layers():
            layer.setVisible(layer.name() == name + PIXEL_SUFFIX)
        self.shown_path = name

    @pyqtSlot(str, bool)
    def showPath(self, name, is_shown):
        """Shown: the one Gridz path shown (Photoshop shows the selected path
        only). Hidden: that path alone."""
        layers = [layer for layer in (self.path_layer(name), self.pixel_layer(name))
                  if layer is not None]
        if not layers:
            return
        if not is_shown:
            for layer in layers:
                layer.setVisible(False)
        else:
            self.show_only(name)
        self.document().refreshProjection()

    @pyqtSlot(str, str)
    def dispatch(self, event_type, data_json):
        self.events.append((event_type, json.loads(data_json)))

    @pyqtSlot(str)
    def alert(self, message):
        self.events.append(("alert", message))

    # Tools

    @pyqtSlot(result=str)
    def currentTool(self):
        """The checked tool button of Krita's toolbox (named after its tool id)."""
        window = krita().activeWindow()
        if window is not None:
            for button in window.qwindow().findChildren(QToolButton):
                name = button.objectName()
                if button.isCheckable() and button.isChecked() and (
                        "/" in name or name.endswith("Tool")):
                    return name
        return self.selected_tool

    @pyqtSlot(str)
    def selectTool(self, tool_id):
        """Edit Shapes: the path shown last made the active layer (its shape
        is what the tool edits); any other tool gives the user's layer back."""
        document = self.document()
        if document is not None:
            self.switch_layer(document, tool_id == EDIT_SHAPES_TOOL)
        action = krita().action(tool_id)
        if action is not None:
            action.trigger()
        self.selected_tool = tool_id

    def switch_layer(self, document, is_editing):
        layer = self.shown_path and self.path_layer(self.shown_path)
        if is_editing and layer is not None:
            active = document.activeNode()
            if active is not None and active.uniqueId() != layer.uniqueId():
                self.node_before_edit = active
            document.setActiveNode(layer)
            return
        if not is_editing and self.node_before_edit is not None:
            document.setActiveNode(self.node_before_edit)
            self.node_before_edit = None

    # Printed grids and their groups

    def group_layers(self, document):
        """Every group layer but Gridz's own."""
        gridz = self.group(document)
        return [node for node in walk(document.rootNode()) if node.type() == "grouplayer" and (
            gridz is None or node.uniqueId() != gridz.uniqueId())]

    @pyqtSlot(result=str)
    def groupNames(self):
        document = self.document()
        if document is None:
            return "[]"
        return json.dumps([group.name() for group in self.group_layers(document)])

    @pyqtSlot(int, str)
    def renameGroup(self, index, new_name):
        groups = self.group_layers(self.document())
        if 0 <= index < len(groups):
            groups[index].setName(new_name)

    def free_number(self, document):
        used = set()
        for node in walk(document.rootNode()):
            used.update(USED_NUMBER.findall(node.name()))
        for number in range(MAX_PRINTED_LAYERS):
            if str(number) not in used:
                return number
        return None

    def group_named(self, document, group_name):
        for group in self.group_layers(document):
            if group.name() == group_name:
                return group
        group = document.createGroupLayer(group_name)
        root = document.rootNode()
        gridz = self.group(document)
        # Under the Gridz group, so the live grid stays on top.
        below = [child for child in root.childNodes()
                 if gridz is None or child.uniqueId() != gridz.uniqueId()]
        root.addChildNode(group, below[-1] if below else None)
        return group

    @pyqtSlot(str, str, str)
    def printGrid(self, grid_name, rotation_label, group_name):
        """The grid's pixels frozen: a faint locked copy of its paint layer,
        "Gridz N [rx,ry,rz]", inside its camera's group (as UXP prints its
        image layer)."""
        document = self.document()
        pixels = None if document is None else self.pixel_layer(grid_name)
        if pixels is None:
            return
        number = self.free_number(document)
        name = GRID_NAME if number is None else "%s %d %s" % (GRID_NAME, number, rotation_label)
        printed = pixels.duplicate()
        printed.setName(name)
        printed.setVisible(True)
        printed.setOpacity(PRINT_OPACITY)
        printed.setLocked(True)
        add_on_top(self.group_named(document, group_name), printed)
        self.showPath(grid_name, False)
        document.refreshProjection()

    # Frame (polled by the docker)

    def grid_frame(self):
        """(turn in degrees, scale) of the grid shape's transform, or None."""
        shape = self.shape(GRID_NAME)
        return None if shape is None else paths.frame_of(absolute_matrix(shape))

    def drawn_frame(self):
        layer = self.path_layer(GRID_NAME)
        kept = None if layer is None else self.written.get(layer.uniqueId().toString())
        return None if kept is None else paths.frame_of(kept[2])

    def frame_change(self, old_canvas):
        """What changed the frame since the grid was drawn, as reframe's
        (kind, angle): a turn of the grid's transform is an image rotation
        (clockwise degrees), a new scale an image resize, else a crop or a
        canvas resize (Krita moved the shapes with the image). None: no grid
        drawn by this session, or the same canvas."""
        document = self.document()
        drawn, now = self.drawn_frame(), self.grid_frame()
        if document is None or drawn is None or now is None:
            return None
        if (document.width(), document.height()) == (old_canvas["width"], old_canvas["height"]):
            return None
        turn = (now[0] - drawn[0] + 180.0) % 360.0 - 180.0
        if abs(turn) > 0.01:
            return "rotate", round(turn, 6)
        if drawn[1] and abs(now[1] / drawn[1] - 1.0) > 1e-6:
            return "imageSize", 0
        return "crop", 0
