// The panel's view of Photoshop in UXP, in place of CEP's CSInterface:
// host calls (bridge.call), the host's events (same names as CEP's), the
// document switch, Photoshop's own events (crop, resize...), the flyout menu
// and the plugin commands that replace the [Gridz] menu scripts.
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

GridzPanel.host = (function () {
  const photoshop = require('photoshop');
  const uxp = require('uxp');
  const { createBridge } = require('./host/bridge.js');
  const MORE_PRODUCTS_URL = 'https://gumroad.com/guillaumekuc';
  // Photoshop events after which the active document may have changed.
  const DOCUMENT_EVENTS = ['select', 'open', 'close', 'make'];
  // Panel-side events: the document switch and the plugin commands.
  const PANEL_EVENTS = ['documentAfterActivate', 'documentAfterDeactivate', 'gridzGrab',
    'gridzVisibilityToggle', 'gridzPrint'];
  const bridge = createBridge(photoshop);
  const panelListeners = new Map(PANEL_EVENTS.map((type) => [type, new Set()]));
  let activeDocumentId = currentDocumentId();

  function currentDocumentId() {
    try {
      return photoshop.app.activeDocument ? photoshop.app.activeDocument.id : null;
    } catch (noDocument) {
      return null;
    }
  }

  function emitPanelEvent(type, data) {
    [...panelListeners.get(type)].forEach((listener) => listener({ type, data }));
  }

  function addEventListener(type, listener) {
    if (panelListeners.has(type)) {
      panelListeners.get(type).add(listener);
      return;
    }

    bridge.addEventListener(type, listener);
  }

  function removeEventListener(type, listener) {
    if (panelListeners.has(type)) {
      panelListeners.get(type).delete(listener);
      return;
    }

    bridge.removeEventListener(type, listener);
  }

  // A host call, as a promise of its answer. Failures are logged by the
  // bridge; callers that ignore the answer never see them as unhandled.
  function call(name, ...args) {
    const result = bridge.call(name, ...args);
    result.catch(() => {});

    return result;
  }

  // CEP's documentAfterDeactivate / documentAfterActivate, from the events
  // that can change the active document.
  function watchDocumentSwitch() {
    photoshop.action.addNotificationListener(DOCUMENT_EVENTS, () => {
      const documentId = currentDocumentId();
      if (documentId === activeDocumentId) {
        return;
      }

      emitPanelEvent('documentAfterDeactivate', activeDocumentId);
      activeDocumentId = documentId;
      if (documentId !== null) {
        emitPanelEvent('documentAfterActivate', documentId);
      }
    });
  }

  // listener(eventName, descriptor) for each of Photoshop's events named.
  function listenToPhotoshop(eventNames, listener) {
    photoshop.action.addNotificationListener(eventNames, listener);
  }

  function openUrl(url) {
    uxp.shell.openExternal(url);
  }

  // The yes/no question CEP asked with confirm(): a modal <dialog>.
  async function confirmAction(message) {
    const dialog = document.querySelector('#confirmDialog');
    dialog.querySelector('.message').textContent = message;
    dialog.querySelectorAll('[data-answer]').forEach((button) => {
      button.onclick = () => dialog.close(button.getAttribute('data-answer'));
    });
    const answer = await dialog.uxpShowModal({ title: 'Gridz', resize: 'none' });

    return answer === 'ok';
  }

  function setupEntrypoints() {
    uxp.entrypoints.setup({
      panels: {
        gridzPanel: {
          // UXP 6 (Photoshop 24) rejects a panel without create or show.
          show() {},
          invokeMenu(menuId) {
            if (menuId === 'more') {
              openUrl(MORE_PRODUCTS_URL);
            }
          },
        },
      },
      commands: {
        gridzGrab: () => emitPanelEvent('gridzGrab'),
        gridzVisibilityToggle: () => emitPanelEvent('gridzVisibilityToggle'),
        gridzPrint: () => emitPanelEvent('gridzPrint'),
      },
    });
  }

  setupEntrypoints();
  watchDocumentSwitch();

  return { call, addEventListener, removeEventListener, listenToPhotoshop, confirmAction, openUrl };
}());
