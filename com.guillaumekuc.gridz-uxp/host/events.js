// The host's events for the panel (Observer). CEP sent them across its event
// bus (CSXSEvent); in UXP the panel and the host share one JS context, so a
// plain emitter keeps the same event names and listener shape.
function createEvents() {
  const listeners = new Map();

  function listenersOf(type) {
    if (!listeners.has(type)) {
      listeners.set(type, new Set());
    }

    return listeners.get(type);
  }

  function addEventListener(type, listener) {
    listenersOf(type).add(listener);
  }

  function removeEventListener(type, listener) {
    listenersOf(type).delete(listener);
  }

  // Listeners get { type, data } like a CSXS event.
  function emit(type, data) {
    [...listenersOf(type)].forEach((listener) => listener({ type, data }));
  }

  return { addEventListener, removeEventListener, emit };
}

module.exports = { createEvents };
