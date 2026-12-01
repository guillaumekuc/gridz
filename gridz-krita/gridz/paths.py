"""Gridz paths <-> SVG, no Krita needed (unit-tested on its own).

The facade's paths are lists of sub paths, each a list of points [x, y] or
[x, y, handleX, handleY] in pixels (a bezier handle carrying a direction, as
in Photoshop). Krita keeps vector shapes in points (1/72 in): SVG goes in with
a pixel viewBox and comes back from Shape.toSvg() as points under a transform.

A point with a handle is written as a one-segment curve back onto itself,
"M x y C hx hy x y x y", and read back as one node with that handle.
"""
import math
import re

# A handle closer than this (px) to its anchor is none.
HANDLE_EPSILON = 1e-6
NUMBER = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
COMMAND = re.compile(r"[MmLlHhVvCcZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
TRANSFORM = re.compile(r"(matrix|translate|scale|rotate)\s*\(([^)]*)\)")
ATTRIBUTE = r'\s%s="([^"]*)"'


def number_text(value):
    """Shortest exact text for a float (repr round-trips)."""
    return repr(float(value))


def point_text(x, y):
    return number_text(x) + " " + number_text(y)


def sub_path_data(points):
    """One sub path as SVG path data."""
    first = points[0]
    if len(points) == 1 and len(first) > 2 and (
            abs(first[2] - first[0]) > HANDLE_EPSILON or abs(first[3] - first[1]) > HANDLE_EPSILON):
        anchor = point_text(first[0], first[1])
        return "M%s C%s %s %s" % (anchor, point_text(first[2], first[3]), anchor, anchor)

    data = "M" + point_text(first[0], first[1])
    for point in points[1:]:
        data += " L" + point_text(point[0], point[1])
    return data


def path_data(point_lists):
    return " ".join(sub_path_data(points) for points in point_lists if points)


def escaped(text):
    return (text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;"))


def svg_document(name, point_lists, width, height, style):
    """An SVG holding one path named name, in pixels (the viewBox), for
    VectorLayer.addShapesFromSvg. style: SVG presentation attributes."""
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" viewBox="0 0 %s %s">'
            '<path id="%s" d="%s" %s/></svg>') % (
        width, height, width, height, escaped(name), path_data(point_lists), style)


def multiplied(first, second):
    """first · second for affine matrices (a, b, c, d, e, f) as SVG writes them:
    the product applies second, then first (as "first second" in a transform list)."""
    a1, b1, c1, d1, e1, f1 = first
    a2, b2, c2, d2, e2, f2 = second
    return (a1 * a2 + c1 * b2, b1 * a2 + d1 * b2,
            a1 * c2 + c1 * d2, b1 * c2 + d1 * d2,
            a1 * e2 + c1 * f2 + e1, b1 * e2 + d1 * f2 + f1)


def transform_matrix(text):
    """An SVG transform attribute as one matrix (a, b, c, d, e, f)."""
    matrix = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    for kind, arguments in TRANSFORM.findall(text or ""):
        values = [float(value) for value in NUMBER.findall(arguments)]
        if kind == "matrix" and len(values) == 6:
            step = tuple(values)
        elif kind == "translate":
            step = (1.0, 0.0, 0.0, 1.0, values[0], values[1] if len(values) > 1 else 0.0)
        elif kind == "scale":
            step = (values[0], 0.0, 0.0, values[1] if len(values) > 1 else values[0], 0.0, 0.0)
        else:
            angle = math.radians(values[0])
            step = (math.cos(angle), math.sin(angle), -math.sin(angle), math.cos(angle), 0.0, 0.0)
        matrix = multiplied(matrix, step)
    return matrix


def attribute(svg, name):
    found = re.search(ATTRIBUTE % name, svg)
    return found.group(1) if found else None


def parsed_nodes(data):
    """SVG path data as sub paths of nodes [x, y, handleX, handleY, isCurveEnd]:
    the handle is the node's outgoing control point (its anchor when none)."""
    tokens = COMMAND.findall(data or "")
    sub_paths = []
    current = None
    position = [0.0, 0.0]
    start = [0.0, 0.0]
    command = None
    index = 0

    def take(count):
        nonlocal index
        values = [float(token) for token in tokens[index:index + count]]
        index += count
        return values

    def add_node(x, y, is_curve_end=False):
        current.append([x, y, x, y, is_curve_end])

    while index < len(tokens):
        if tokens[index].isalpha():
            command = tokens[index]
            index += 1
            if command in "Zz":
                position = list(start)
                continue
        relative = command.islower()
        origin = position if relative else [0.0, 0.0]
        upper = command.upper()
        if upper == "M":
            x, y = take(2)
            position = [origin[0] + x, origin[1] + y]
            start = list(position)
            current = []
            sub_paths.append(current)
            add_node(position[0], position[1])
            command = "l" if relative else "L"
        elif upper == "L":
            x, y = take(2)
            position = [origin[0] + x, origin[1] + y]
            add_node(position[0], position[1])
        elif upper == "H":
            (x,) = take(1)
            position = [origin[0] + x if relative else x, position[1]]
            add_node(position[0], position[1])
        elif upper == "V":
            (y,) = take(1)
            position = [position[0], origin[1] + y if relative else y]
            add_node(position[0], position[1])
        elif upper == "C":
            x1, y1, _x2, _y2, x, y = take(6)
            current[-1][2:4] = [origin[0] + x1, origin[1] + y1]
            position = [origin[0] + x, origin[1] + y]
            add_node(position[0], position[1], True)
        else:
            break
    return sub_paths


def collapsed(nodes, epsilon):
    """A sub path written as "M a C h a a" is one node with handle h."""
    if (len(nodes) == 2 and nodes[1][4] and abs(nodes[1][0] - nodes[0][0]) < epsilon
            and abs(nodes[1][1] - nodes[0][1]) < epsilon):
        return [nodes[0]]
    return nodes


def read_svg_path(svg, pixels_per_point_x, pixels_per_point_y, matrix=None):
    """Shape.toSvg() of a path shape -> point lists in pixels, each point
    [x, y, handleX, handleY]. matrix: the shape's absolute transform (to
    points), else its own transform attribute; points are then scaled by the
    document's resolution."""
    a, b, c, d, e, f = matrix or transform_matrix(attribute(svg, "transform"))
    scale = math.sqrt(abs(a * d - b * c)) or 1.0
    lists = []
    for nodes in parsed_nodes(attribute(svg, "d")):
        points = []
        for node in collapsed(nodes, 1e-6 / scale):
            anchor = (a * node[0] + c * node[1] + e, b * node[0] + d * node[1] + f)
            handle = (a * node[2] + c * node[3] + e, b * node[2] + d * node[3] + f)
            points.append([anchor[0] * pixels_per_point_x, anchor[1] * pixels_per_point_y,
                           handle[0] * pixels_per_point_x, handle[1] * pixels_per_point_y])
        lists.append(points)
    return lists


def frame_of(matrix):
    """The turn (degrees, clockwise on screen) and scale of a transform."""
    a, b = matrix[0], matrix[1]
    return math.degrees(math.atan2(b, a)), math.hypot(a, b)
