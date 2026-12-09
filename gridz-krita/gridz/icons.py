"""The panel's icons, the UXP panel's SVGs (icons.json, built from
com.guillaumekuc.gridz-uxp/icons/svg by `npm run build`), drawn in a colour
given by the theme: icon(name, color) is a QIcon, its shape centred in a
square at the screen's pixel ratio."""
import json
import os

from PyQt5.QtCore import QByteArray, QRectF, QSize, Qt
from PyQt5.QtGui import QGuiApplication, QIcon, QPainter, QPixmap
from PyQt5.QtSvg import QSvgRenderer

ICON_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icons.json")
ICON_SIZE = 16
SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" fill="%s">%s</svg>'

with open(ICON_FILE, encoding="utf-8") as source:
    SHAPES = json.load(source)


def pixmap(name, color, size=ICON_SIZE):
    shape = SHAPES[name]
    renderer = QSvgRenderer(QByteArray((SVG % (shape["viewBox"], color.name(), shape["shapes"])).encode("utf-8")))
    ratio = QGuiApplication.primaryScreen().devicePixelRatio() if QGuiApplication.primaryScreen() else 1.0
    image = QPixmap(QSize(round(size * ratio), round(size * ratio)))
    image.fill(Qt.transparent)
    view = renderer.viewBoxF()
    scale = size * ratio / max(view.width(), view.height())
    width, height = view.width() * scale, view.height() * scale
    painter = QPainter(image)
    painter.setRenderHint(QPainter.Antialiasing)
    renderer.render(painter, QRectF((image.width() - width) / 2, (image.height() - height) / 2, width, height))
    painter.end()
    image.setDevicePixelRatio(ratio)
    return image


def icon(name, color, size=ICON_SIZE):
    return QIcon(pixmap(name, color, size))
