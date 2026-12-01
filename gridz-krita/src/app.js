// The two ExtendScript globals the CEP facade (Host/gridz.jsx) reads besides
// its adapter: `app` (is a document open, its id) and `alert`, both answered
// by Krita's side (gridz/native.py).
/* exported app, alert */
var app = {
  get documents() {
    return { length: kritaNative.hasDocument() ? 1 : 0 };
  },
  get activeDocument() {
    return { id: kritaNative.documentId() };
  }
};

function alert(message) {
  kritaNative.alert(String(message));
}
