// The panel's view of Photoshop in UXP, in place of CEP's CSInterface:
// host calls (bridge.call), the host's events (same names as CEP's), the
// watched document (switch, frame and history changes), the flyout menu
// and the plugin commands that replace the [Gridz] menu scripts.
/* exported GridzPanel */
var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});

GridzPanel.host = (function () {
  const photoshop = require('photoshop');
  const uxp = require('uxp');
  // UXP resolves this from the plugin root, not from js/: typed by hand.
  const BRIDGE_PATH = './host/bridge.js';
  const { createBridge } = /** @type {typeof import('../host/bridge.js')} */ (require(BRIDGE_PATH));
  const MORE_PRODUCTS_URL = 'https://gumroad.com/guillaumekuc';
  // Photoshop events after which the document may have changed: they only
  // make the watcher look sooner.
  const DOCUMENT_EVENTS = ['select', 'open', 'close', 'make', 'crop', 'canvasSize', 'imageSize',
    'rotateEventEnum', 'trim', 'revealAll'];
  const WATCH_MS = 300;
  // Panel-side events: the document switch, a frame or history change, and
  // the plugin commands.
  const PANEL_EVENTS = ['documentAfterActivate', 'documentAfterDeactivate', 'documentChanged',
    'gridzGrab', 'gridzVisibilityToggle', 'gridzPrint'];
  const bridge = createBridge(photoshop);
  const panelListeners = new Map(PANEL_EVENTS.map((type) => [type, new Set()]));
  let watched = readDocument();
  let pendingCalls = 0;

  // The active document as the watcher compares it, or null without one.
  function readDocument() {
    try {
      const document = photoshop.app.activeDocument;
      if (!document) {
        return null;
      }

      const states = document.historyStates;
      const active = document.activeHistoryState;

      return {
        id: document.id,
        width: document.width,
        height: document.height,
        historyId: active ? active.id : null,
        newestId: states && states.length ? states[states.length - 1].id : null,
      };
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
  // What Gridz does is its own: the document is read again once the calls
  // settle, so the watcher never takes it for a change.
  /**
   * @template {HostCallName} Name
   * @param {Name} name
   * @param {HostArgs<Name>} args
   * @returns {HostAnswer<Name>}
   */
  function call(name, ...args) {
    pendingCalls++;
    const result = bridge.call(name, ...args);
    result.catch(() => {}).then(() => {
      pendingCalls--;
      if (pendingCalls === 0) {
        watched = readDocument();
      }
    });

    return result;
  }

  // A step the user (or a script, another plugin) added: the newest state,
  // past the newest one seen. Else undo, redo or a state picked.
  function isNewStep(before, now) {
    return now.historyId === now.newestId && now.newestId !== before.newestId &&
      now.historyId > before.newestId;
  }

  // Photoshop sends no event for scripted actions (this plugin's, another's,
  // ExtendScript's), so the document is read on a timer and every change,
  // whatever made it, takes the same way: another document is a switch; on
  // the same one, a step that changed the canvas size is a 'frame' change
  // and a move through the history a 'history' one.
  function checkDocument() {
    if (pendingCalls > 0) {
      return;
    }

    const before = watched;
    const now = readDocument();
    watched = now;
    if ((before && before.id) !== (now && now.id)) {
      emitPanelEvent('documentAfterDeactivate', before && before.id);
      if (now !== null) {
        emitPanelEvent('documentAfterActivate', now.id);
      }
      return;
    }
    if (now === null || before.historyId === now.historyId) {
      return;
    }
    if (!isNewStep(before, now)) {
      emitPanelEvent('documentChanged', 'history');
    } else if (before.width !== now.width || before.height !== now.height) {
      emitPanelEvent('documentChanged', 'frame');
    }
  }

  function watchDocument() {
    setInterval(checkDocument, WATCH_MS);
    photoshop.action.addNotificationListener(DOCUMENT_EVENTS, checkDocument);
  }

  function openUrl(url) {
    uxp.shell.openExternal(url);
  }

  // The yes/no question CEP asked with confirm(): a modal <dialog>.
  async function confirmAction(message) {
    const dialog = /** @type {HTMLDialogElement & { uxpShowModal: Function }} */ (document.querySelector('#confirmDialog'));
    dialog.querySelector('.message').textContent = message;
    dialog.querySelectorAll('[data-answer]').forEach((/** @type {HTMLElement} */ button) => {
      button.onclick = () => dialog.close(button.getAttribute('data-answer'));
    });
    const answer = await dialog.uxpShowModal({ title: 'Gridz', resize: 'none' });

    return answer === 'ok';
  }

  function setupEntrypoints() {
    // The UXP types ask setup for the whole Entrypoints object.
    uxp.entrypoints.setup(/** @type {any} */ ({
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
    }));
  }

  setupEntrypoints();
  watchDocument();

  return { call, addEventListener, removeEventListener, confirmAction, openUrl };
}());
