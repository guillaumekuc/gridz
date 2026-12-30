"""Krita's side of the Gridz host: the `kritaNative` object the adapter
(src/krita.js, in host.js) calls from the QJSEngine, with JSON in and out.

The live grid is one locked paint layer, "Gridz", on top of the stack, its
rays painted with QPainter (Krita takes seconds to rasterize hundreds of
vector rays on a large canvas). Its values (the four handles, a curved grid's
lens) are a document annotation: saved in the .kra, not shown in the layer
list. It also holds what tells a crop, resize or rotation since (frame.py).

Persp. Match and Grab need vector layers while the user drags them (Edit
Shapes): one per path, named like the Photoshop path and holding one path
shape. While Persp. Match is closed the guides are an annotation too. A path
is replaced by replacing its layer: Krita crashes removing a shape once the
image was cropped, never a layer. Coordinates cross in pixels; Krita keeps
points (1/72 in), so they are scaled by the document's resolution here and
the document itself is never resized.

Files of the first version hold a "Gridz" group: a vector layer "Gridz" (the
handles), its pixels in "Gridz grid", the guides. Read as they are; the next
redraw replaces the group.
"""
import json
import re

from PyQt5.QtCore import QByteArray, QObject, QUuid, pyqtSlot
from PyQt5.QtWidgets import QToolButton

from . import frame, paths, raster

GRID_NAME = "Gridz"
PREVIEW_NAME = "preview [Gridz]"
LEGACY_GROUP_NAME = "Gridz"
LEGACY_PIXEL_SUFFIX = " grid"
GRID_ANNOTATION = "gridz/grid"
GUIDES_ANNOTATION = "gridz/guides"
PRINT_OPACITY = round(255 * 0.30)
# Shown paths: the grid thin, the paths the user drags with Edit Shapes
# (guides, grab handles) bolder, the preview like the grid.
STYLES = {
    "grid": 'fill="none" stroke="#2e8bff" stroke-width="1"',
    "guides": 'fill="none" stroke="#ff7a1a" stroke-width="2"',
    "grab": 'fill="none" stroke="#ff3b30" stroke-width="2"',
}
PRINTED_NAME = "Grid"
# "Gridz N ...": the printed layers of earlier versions.
USED_NUMBER = re.compile(r"(?:Grid #|Gridz )(\d+) ")
MAX_PRINTED_LAYERS = 10000
EDIT_SHAPES_TOOL = "PathTool"
PAINTED_PATHS = (GRID_NAME, PREVIEW_NAME)
VECTOR_PATH = re.compile(r"(guides \dVP|grab|[ltrb]VP) \[Gridz\]")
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


def exact_lists(point_lists):
    """Every point as [x, y, handleX, handleY]."""
    return [[point if len(point) > 2 else point + point for point in points] for points in point_lists]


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

    @staticmethod
    def read_annotation(document, kind):
        text = bytes(document.annotation(kind))
        return json.loads(text.decode("utf-8")) if text else None

    @staticmethod
    def write_annotation(document, kind, description, value):
        document.setAnnotation(kind, description, QByteArray(json.dumps(value).encode("utf-8")))

    @staticmethod
    def legacy_group(document):
        for node in document.rootNode().childNodes():
            if node.type() == "grouplayer" and node.name() == LEGACY_GROUP_NAME:
                return node
        return None

    def legacy_layers(self, document):
        """Gridz's own layers in the group of the first version."""
        group = self.legacy_group(document)
        if group is None:
            return []
        painted = [name + LEGACY_PIXEL_SUFFIX for name in PAINTED_PATHS]
        return [node for node in group.childNodes() if
                (node.type() == "paintlayer" and node.name() in painted) or
                (node.type() == "vectorlayer" and (
                    node.name() == GRID_NAME or VECTOR_PATH.fullmatch(node.name())))]

    def path_layers(self):
        """The vector layers holding a path."""
        document = self.document()
        if document is None:
            return []
        return [node for node in document.rootNode().childNodes()
                if node.type() == "vectorlayer" and VECTOR_PATH.fullmatch(node.name())] + [
                    node for node in self.legacy_layers(document) if node.type() == "vectorlayer"]

    def path_layer(self, name):
        for layer in self.path_layers():
            if layer.name() == name:
                return layer
        return None

    def pixel_layers(self):
        """{path name: its paint layer}, those to be repainted left out. The
        grid's is the one its annotation names, wherever the user put it."""
        document = self.document()
        if document is None:
            return {}
        layers = {node.name()[:-len(LEGACY_PIXEL_SUFFIX)]: node
                  for node in self.legacy_layers(document) if node.type() == "paintlayer"}
        layers.update({node.name(): node for node in document.rootNode().childNodes()
                       if node.type() == "paintlayer" and node.name() in PAINTED_PATHS})
        record = self.read_annotation(document, GRID_ANNOTATION)
        if record is not None:
            layer = document.nodeByUniqueID(QUuid(record["layer"]))
            if layer is not None:
                layers[GRID_NAME] = layer
        return {name: layer for name, layer in layers.items() if name not in self.spare_pixels}

    def pixel_layer(self, name):
        return self.pixel_layers().get(name)

    def grid_record(self, document):
        """The grid's annotation, or None: no grid, its layer deleted by the
        user, or a file of the first version."""
        record = self.read_annotation(document, GRID_ANNOTATION)
        layer = self.spare_pixels.get(GRID_NAME) or self.pixel_layer(GRID_NAME)
        return None if record is None or layer is None else record

    def movement(self, document):
        """What moved the grid since it was drawn (frame.movement), or None."""
        record = self.grid_record(document)
        if record is None:
            return None
        layer = self.spare_pixels.get(GRID_NAME) or self.pixel_layer(GRID_NAME)
        size, position = (document.width(), document.height()), layer.position()
        return frame.movement(record["canvas"], size, (position.x(), position.y()), record["marks"],
                              lambda: bytes(layer.pixelData(0, 0, *size))[3::4])

    def paint_pixels(self, document, name, point_lists, layer=None):
        """point_lists painted into layer, or into a new locked paint layer
        on top of the stack. The layer and its pixel bytes."""
        if layer is None:
            layer = document.createNode(name, "paintlayer")
            if (layer.colorModel(), layer.colorDepth()) != PIXEL_COLOR_SPACE[:2]:
                layer.setColorSpace(*PIXEL_COLOR_SPACE)
            active = document.activeNode()
            if name == PREVIEW_NAME:
                self.add_under_guides(document, layer)
            else:
                add_on_top(document.rootNode(), layer)
            self.give_back(document, active)
        width, height = document.width(), document.height()
        pixels = raster.paint(point_lists, width, height)
        layer.setPixelData(pixels, 0, 0, width, height)
        layer.setLocked(True)
        self.painted_sizes[layer.uniqueId().toString()] = (width, height)
        return layer, pixels

    def give_back(self, document, active):
        """Krita makes an added layer the active one, and drops Edit Shapes
        when that is a paint layer: the one active before is active again."""
        if active is None:
            return
        edited = self.shown_path and self.path_layer(self.shown_path)
        if edited and edited.uniqueId() == active.uniqueId():
            self.edit_shown_path()
        else:
            document.setActiveNode(active)

    def add_under_guides(self, document, layer):
        """The preview right under the guides, whose lines and nodes stay
        in view (on top of the stack without guides)."""
        nodes = document.rootNode().childNodes()
        below = nodes[-1] if nodes else None
        for index, node in enumerate(nodes):
            if self.is_guides(node):
                below = nodes[index - 1] if index else None
        document.rootNode().addChildNode(layer, below)

    @staticmethod
    def is_guides(node):
        return node.type() == "vectorlayer" and node.name().startswith("guides") and (
            VECTOR_PATH.fullmatch(node.name()) is not None)

    def shape(self, name):
        return self.shape_in(self.path_layer(name))

    @staticmethod
    def shape_in(layer):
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
        document = self.document()
        if document is None:
            return False
        if name == GRID_NAME:
            return name not in self.spare_pixels and (
                self.grid_record(document) is not None or self.shape(name) is not None)
        return (self.shape(name) is not None or self.pixel_layer(name) is not None or
                self.stored_guides(document, name) is not None)

    @pyqtSlot(str, result=str)
    def readPath(self, name):
        document = self.document()
        if document is None or name in self.spare_pixels:
            return ""
        record = self.grid_record(document) if name == GRID_NAME else None
        if record is not None:
            moved = self.movement(document)
            return json.dumps(record["points"] if moved is None else
                              frame.moved_lists(moved[2], record["points"]))
        layer = self.path_layer(name)
        shape = self.shape(name)
        if shape is None:
            stored = self.stored_guides(document, name)
            if stored is not None:
                return json.dumps(stored)
            pixels = self.pixel_layer(name)
            kept = pixels and self.written.get(pixels.uniqueId().toString())
            return json.dumps(kept[1]) if kept else ""
        svg, matrix = shape.toSvg(), absolute_matrix(shape)
        kept = self.written.get(layer.uniqueId().toString())
        if kept is not None and kept[0] == svg and kept[2] == matrix:
            return json.dumps(kept[1])
        scale_x, scale_y = self.pixels_per_point(document)
        return json.dumps(paths.read_svg_path(svg, scale_x, scale_y, matrix))

    @pyqtSlot(str, str)
    def writePath(self, name, point_lists_json):
        """The path drawn, replacing any other of that name, shown alone (as a
        new Photoshop path is the one shown)."""
        document = self.document()
        if document is None:
            return
        point_lists = json.loads(point_lists_json)
        if name in PAINTED_PATHS:
            self.write_painted(document, name, point_lists)
        else:
            self.write_vector(document, name, point_lists)
        self.show_only(name)
        document.refreshProjection()

    def write_painted(self, document, name, point_lists):
        """Repainted in place while the canvas keeps its size (adding and
        removing layers is most of a redraw's time), else in a new layer, so
        a layer is always painted at position 0, 0."""
        if name == GRID_NAME:
            self.carry_guides(document)
        size = (document.width(), document.height())
        pixels = self.spare_pixels.pop(name, None) or self.pixel_layer(name)
        if pixels is not None and (self.painted_sizes.get(pixels.uniqueId().toString()) != size or
                                   (pixels.position().x(), pixels.position().y()) != (0, 0)):
            self.remove_nodes(document, [pixels])
            pixels = None
        # The grid's leading one-node sub paths are its values (the handles,
        # then a curved grid's lens); its rays have two nodes or more.
        value_count = 0
        if name == GRID_NAME:
            value_count = next((index for index, points in enumerate(point_lists) if len(points) != 1),
                               len(point_lists))
        pixels, painted = self.paint_pixels(document, name, point_lists[value_count:], pixels)
        if name != GRID_NAME:
            self.written[pixels.uniqueId().toString()] = (None, exact_lists(point_lists), None)
            return
        self.write_annotation(document, GRID_ANNOTATION, "Gridz live grid", {
            "layer": pixels.uniqueId().toString(), "points": exact_lists(point_lists[:value_count]),
            "canvas": size, "marks": frame.marks_on(point_lists[value_count:], size,
                                                    lambda x, y: painted[4 * (y * size[0] + x) + 3])})
        self.remove_legacy(document)

    def write_vector(self, document, name, point_lists):
        old, active = self.path_layer(name), document.activeNode()
        is_active = old is not None and active is not None and active.uniqueId() == old.uniqueId()
        layer = document.createVectorLayer(name)
        add_on_top(document.rootNode(), layer)
        added = layer.addShapesFromSvg(paths.svg_document(
            name, point_lists, document.width(), document.height(), style_for(name)))
        if added:
            self.written[layer.uniqueId().toString()] = (
                added[0].toSvg(), exact_lists(point_lists), absolute_matrix(added[0]))
        if is_active:
            # Edited right now: Edit Shapes goes on with the new one.
            document.setActiveNode(layer)
            self.select_shape(layer)
        else:
            self.give_back(document, active)
        if old is not None:
            self.remove_nodes(document, [old])
        self.forget_guides(document, name)

    @pyqtSlot(str)
    def removePath(self, name):
        """The path's layers removed; its paint layer only hidden until the
        host call ends (finish_call), so a redraw (remove, then write)
        repaints it in place."""
        document = self.document()
        if document is None:
            return
        pixels = self.pixel_layer(name)
        if pixels is not None:
            self.written.pop(pixels.uniqueId().toString(), None)
            pixels.setVisible(False)
            self.spare_pixels[name] = pixels
        layer = self.path_layer(name)
        if layer is not None:
            self.remove_nodes(document, [layer])
        self.forget_guides(document, name)

    def finish_call(self):
        """End of a host call: paint layers of removed paths not drawn again go."""
        spare, self.spare_pixels = self.spare_pixels, {}
        if not spare:
            return
        document = self.document()
        self.remove_nodes(document, list(spare.values()))
        if GRID_NAME in spare:
            document.removeAnnotation(GRID_ANNOTATION)
            self.remove_legacy(document)

    def remove_nodes(self, document, layers):
        """Layers removed; the active one, if among them, gives way to the
        user's."""
        ids = [layer.uniqueId() for layer in layers]
        for layer_id in ids:
            self.painted_sizes.pop(layer_id.toString(), None)
            self.written.pop(layer_id.toString(), None)
        active, target = document.activeNode(), None
        if active is not None and active.uniqueId() in ids:
            others = self.user_layers(document)
            target = self.node_before_edit or (others[-1] if others else None)
            if target is not None:
                document.setActiveNode(target)
        for layer in layers:
            layer.remove()
        if target is not None and document.activeNode() is None:
            document.setActiveNode(target)

    def user_layers(self, document):
        """The layers at the root but Gridz's live ones."""
        own = [layer.uniqueId() for layer in [
            *self.path_layers(), *self.pixel_layers().values(), *self.spare_pixels.values()]]
        group = self.legacy_group(document)
        if group is not None:
            own.append(group.uniqueId())
        return [node for node in document.rootNode().childNodes() if node.uniqueId() not in own]

    def remove_legacy(self, document):
        """The first version's group removed (kept with only the user's
        layers, if some were put in it), its guides stored."""
        group = self.legacy_group(document)
        if group is None:
            return
        for layer in self.legacy_layers(document):
            if layer.name().startswith("guides"):
                self.store_guides(document, layer.name())
        self.remove_nodes(document, self.legacy_layers(document))
        if not group.childNodes():
            self.remove_nodes(document, [group])

    # The guides while Persp. Match is closed

    def store_guides(self, document, name):
        """The guides' layer replaced by an annotation."""
        points = self.readPath(name)
        layer = self.path_layer(name)
        if layer is None or not points:
            return
        self.write_guides(document, name, json.loads(points))
        self.remove_nodes(document, [layer])

    def write_guides(self, document, name, points, canvas=None):
        self.write_annotation(document, GUIDES_ANNOTATION, "Gridz Persp. Match guides", {
            "name": name, "points": points, "canvas": canvas or (document.width(), document.height())})

    def stored_guides(self, document, name):
        """Their point lists, or None: none of that name, or the canvas
        changed with no grid to tell how."""
        stored = self.read_annotation(document, GUIDES_ANNOTATION) if name.startswith("guides") else None
        if stored is None or stored["name"] != name:
            return None
        if stored["canvas"] == [document.width(), document.height()]:
            return stored["points"]
        record, moved = self.grid_record(document), self.movement(document)
        if moved is None or record["canvas"] != stored["canvas"]:
            return None
        return frame.moved_lists(moved[2], stored["points"])

    def carry_guides(self, document):
        """Before the grid is redrawn on a changed canvas: the stored guides
        moved with it (the redraw forgets what changed)."""
        stored = self.read_annotation(document, GUIDES_ANNOTATION)
        if stored is None or stored["canvas"] == [document.width(), document.height()]:
            return
        points = self.stored_guides(document, stored["name"])
        if points is None:
            document.removeAnnotation(GUIDES_ANNOTATION)
        else:
            self.write_guides(document, stored["name"], points)

    def forget_guides(self, document, name):
        stored = self.read_annotation(document, GUIDES_ANNOTATION) if name.startswith("guides") else None
        if stored is not None and stored["name"] == name:
            document.removeAnnotation(GUIDES_ANNOTATION)

    def has_guides(self):
        """Persp. Match has guides to read (their layer, or their shape, may
        have been deleted by hand)."""
        return any(self.is_guides(layer) and self.shape_in(layer) is not None for layer in self.path_layers())

    def kept_guides(self):
        """The guides as kept while Persp. Match is closed, for
        restore_guides; None without any."""
        document = self.document()
        return None if document is None else self.read_annotation(document, GUIDES_ANNOTATION)

    def restore_guides(self, kept):
        document = self.document()
        if document is not None and kept is not None:
            self.write_guides(document, kept["name"], kept["points"], kept["canvas"])

    def stow_match(self):
        """Persp. Match is closed: no layer of it is left (one saved, or left
        by a document switch, while it was open)."""
        document = self.document()
        if document is None:
            return
        for node in document.rootNode().childNodes():
            if self.is_guides(node):
                self.store_guides(document, node.name())
        preview = self.pixel_layer(PREVIEW_NAME)
        if preview is not None:
            self.remove_nodes(document, [preview])

    @staticmethod
    def is_match_path(name):
        return name.startswith("guides") or name == PREVIEW_NAME

    def show_only(self, name):
        """The path shown, the others hidden; the Persp. Match guides and
        their preview show together."""
        def is_shown(other):
            return other == name or (self.is_match_path(name) and self.is_match_path(other))
        for layer in self.path_layers():
            layer.setVisible(is_shown(layer.name()))
        for path_name, layer in self.pixel_layers().items():
            layer.setVisible(is_shown(path_name))
        if name != PREVIEW_NAME:
            self.shown_path = name

    @pyqtSlot(str, bool)
    def showPath(self, name, is_shown):
        """Shown: the one Gridz path shown (Photoshop shows the selected path
        only), but for the guides and the preview, shown together. Hidden:
        that path alone; the guides and the preview leave the
        layer list, the guides stored for next time."""
        document = self.document()
        if document is None:
            return
        if is_shown:
            stored = self.stored_guides(document, name) if self.path_layer(name) is None else None
            if stored is not None:
                self.write_vector(document, name, stored)
        layers = [layer for layer in (self.path_layer(name), self.pixel_layer(name))
                  if layer is not None]
        if not layers:
            return
        if is_shown:
            self.show_only(name)
        elif name.startswith("guides"):
            self.store_guides(document, name)
        elif name == PREVIEW_NAME:
            self.remove_nodes(document, layers)
        else:
            for layer in layers:
                layer.setVisible(False)
        document.refreshProjection()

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

    def edit_shown_path(self):
        """The path shown last ready to drag: its layer active, its shape
        selected, Edit Shapes picked. The facade skips selectTool when that
        tool is already the current one, whatever layer is active."""
        if self.shown_path is not None and self.path_layer(self.shown_path) is not None:
            self.selectTool(EDIT_SHAPES_TOOL)

    @staticmethod
    def select_shape(layer):
        """Edit Shapes shows the nodes of the selected shapes only. No
        window, no selection."""
        shape = KritaNative.shape_in(layer)
        if shape is not None and krita().activeWindow() is not None:
            shape.select()

    @pyqtSlot(str)
    def selectTool(self, tool_id):
        """Edit Shapes: the path shown last made the active layer and its
        shape selected (what the tool edits); any other tool gives the user's
        layer back."""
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
            self.select_shape(layer)
            return
        if not is_editing and self.node_before_edit is not None:
            document.setActiveNode(self.node_before_edit)
            self.node_before_edit = None

    # Printed grids and their groups

    def group_layers(self, document):
        """Every group layer but the first version's."""
        gridz = self.legacy_group(document)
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
        # Under the live grid, so it stays on top.
        below = self.user_layers(document)
        document.rootNode().addChildNode(group, below[-1] if below else None)
        return group

    @pyqtSlot(str, str, str)
    def printGrid(self, grid_name, rotation_label, group_name):
        """The grid's pixels frozen: a faint locked copy of its paint layer,
        "Grid #N [rx, ry, rz]", inside its camera's group (as UXP prints its
        image layer)."""
        document = self.document()
        pixels = None if document is None else self.pixel_layer(grid_name)
        if pixels is None:
            return
        number = self.free_number(document)
        name = PRINTED_NAME if number is None else "%s #%d %s" % (PRINTED_NAME, number, rotation_label)
        printed = pixels.duplicate()
        printed.setName(name)
        printed.setVisible(True)
        printed.setOpacity(PRINT_OPACITY)
        printed.setLocked(True)
        add_on_top(self.group_named(document, group_name), printed)
        self.showPath(grid_name, False)
        document.refreshProjection()

    # Frame (polled by the docker)

    def frame_change(self, old_canvas):
        """What changed the frame since the grid was drawn, as reframe's
        (kind, clockwise angle). None: no grid (or one of the first version,
        not redrawn yet), or the same canvas."""
        document = self.document()
        if document is None or self.grid_record(document) is None:
            return None
        if (document.width(), document.height()) == (old_canvas["width"], old_canvas["height"]):
            return None
        moved = self.movement(document)
        return ("crop", 0) if moved is None else moved[:2]
