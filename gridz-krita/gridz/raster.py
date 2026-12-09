"""The grid's rays as pixels, for its paint layer: 1 px anti-aliased lines in
the grid blue over a transparent canvas, painted with QPainter (Krita
rasterizing the same rays from a vector layer takes seconds on a large
canvas; this takes tens of milliseconds). Same color as the UXP image layer.

Painted premultiplied (QPainter's fast path), then converted: Krita's RGBA
8-bit pixel data is not premultiplied, and QImage's ARGB32 is B, G, R, A in
memory on little-endian machines, which is Krita's channel order.
"""
from PyQt5.QtCore import QLineF, QPointF, Qt
from PyQt5.QtGui import QColor, QImage, QPainter, QPainterPath, QPen

LINE_COLOR = (45, 140, 235, 230)


def segments_path(point_lists):
    """One QPainterPath of the sub paths: [x, y] points joined by lines; a
    point [x, y, c1x, c1y, c2x, c2y] is reached by a cubic from the previous
    one (a curved grid's rays)."""
    path = QPainterPath()
    lines = []
    for points in point_lists:
        if len(points) < 2:
            continue
        if all(len(point) < 6 for point in points):
            lines.extend(QLineF(points[index - 1][0], points[index - 1][1], point[0], point[1])
                         for index, point in enumerate(points) if index)
            continue
        path.moveTo(QPointF(points[0][0], points[0][1]))
        for point in points[1:]:
            if len(point) >= 6:
                path.cubicTo(QPointF(point[2], point[3]), QPointF(point[4], point[5]),
                             QPointF(point[0], point[1]))
            else:
                path.lineTo(QPointF(point[0], point[1]))
    return lines, path


def paint(point_lists, width, height):
    """The RGBA bytes (Krita's order) of the sub paths over a transparent
    width x height canvas."""
    image = QImage(width, height, QImage.Format_ARGB32_Premultiplied)
    image.fill(Qt.transparent)
    painter = QPainter(image)
    painter.setRenderHint(QPainter.Antialiasing, True)
    pen = QPen(QColor(*LINE_COLOR))
    pen.setWidthF(1.0)
    pen.setCosmetic(True)
    painter.setPen(pen)
    lines, path = segments_path(point_lists)
    if lines:
        painter.drawLines(lines)
    if not path.isEmpty():
        painter.drawPath(path)
    painter.end()
    image = image.convertToFormat(QImage.Format_ARGB32)
    bits = image.constBits()
    bits.setsize(image.byteCount())
    return bytes(bits)
