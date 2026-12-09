"""The Gridz host in Krita: a QJSEngine running host.js (core/, the Krita
adapter and the CEP facade, built by `npm run build`) over KritaNative.

call(name, *args) runs Gridz.name(args) as the CEP panel's evalScript did and
returns (answer, events): the events the host dispatched meanwhile
(varArray, canvasArray, gridExists, docId, grabExit, alert), in order.
"""
import json
import os

from PyQt5.QtCore import QObject
from PyQt5.QtQml import QJSEngine

from .native import KritaNative

HOST_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "host.js")


class HostError(RuntimeError):
    pass


class Engine(QObject):
    def __init__(self, parent=None):
        super().__init__(parent)
        # Parented: the engine must never own (and delete) the Python object.
        self.native = KritaNative(self)
        self.js = QJSEngine(self)
        self.js.installExtensions(QJSEngine.ConsoleExtension)
        self.js.globalObject().setProperty("kritaNative", self.js.newQObject(self.native))
        with open(HOST_FILE, encoding="utf-8") as source:
            self.evaluate(source.read(), HOST_FILE)

    def evaluate(self, code, file_name="gridz"):
        result = self.js.evaluate(code, file_name)
        if result.isError():
            raise HostError("%s (line %s)" % (result.toString(), result.property("lineNumber").toInt()))
        return result

    def call(self, name, *args):
        arguments = ", ".join(json.dumps(argument) for argument in args)
        self.native.events = []
        try:
            result = self.evaluate("Gridz.%s(%s)" % (name, arguments))
        finally:
            self.native.finish_call()
            events, self.native.events = self.native.events, []
        answer = None if result.isUndefined() or result.isNull() else result.toVariant()
        return answer, events
