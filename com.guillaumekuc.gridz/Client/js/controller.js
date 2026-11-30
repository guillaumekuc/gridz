// Panel entry point: the bridge to Photoshop, debug settings, and what each
// button and host event does. Three ways to change the grid: panel values
// (update), Grab (move one handle with the pen), Perspective Match (draw the
// three vanishing points).
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

(function () {
  const model = GridzPanel.model;

  function listen(selector, type, listener) {
    document.querySelector(selector).addEventListener(type, listener);
  }

  GridzPanel.settings = {
    isDebugging: false,
    isAlerting: false,
    isInspectButtonShown: false,
    isPersistent: true,
  };
  GridzPanel.host = new CSInterface();
  GridzPanel.ui.init();
  model.initDebugMode();
  model.initPersistent();

  // On load and on every document switch: read the grid back, or defaults.
  model.initGridz();
  GridzPanel.host.addEventListener('documentAfterActivate', model.initGridz);
  GridzPanel.host.addEventListener('documentAfterDeactivate', model.saveCookies);

  listen('#fov', 'change', model.fovToF);
  listen('#fLength', 'change', model.fToFov);
  listen('#fovAxis', 'click', model.fovAxisHandler);

  listen('#generate', 'click', model.generate);
  document.querySelectorAll('.numInput').forEach((item) => {
    item.addEventListener('scrub', model.draft);
    item.addEventListener('fire', model.update);
  });
  listen('#match', 'click', model.perspMatch);
  listen('#vpCount', 'click', model.cycleMatchCount);
  listen('#guides', 'click', model.showGuides);
  listen('#live', 'click', model.toggleLive);
  // Slots are drawn with the pen in Photoshop: their state is read again
  // when the Persp. Match tab opens and when the mouse comes back to the panel.
  listen('#perspMatchBtn', 'click', model.showFilledMatchSlots);
  document.documentElement.addEventListener('mouseenter', () => {
    if (!document.querySelector('#perspMatch').classList.contains('hidden')) {
      model.showFilledMatchSlots();
    }
  });
  listen('#grabBtn', 'click', model.grab);

  listen('#visibility', 'click', model.hideRevealGrid);
  listen('#delete', 'click', model.del);
  listen('#deleteVPs', 'click', model.delVPs);
  listen('.print', 'click', model.print);

  // Sent by the [Gridz] menu scripts, which the user can bind to shortcuts.
  GridzPanel.host.addEventListener('gridzGrab', model.distantGrab);
  GridzPanel.host.addEventListener('gridzVisibilityToggle', model.distantHideRevealGrid);
  GridzPanel.host.addEventListener('gridzPrint', model.print);

  // Crop, resize, rotate: the values follow the new frame. Last, so a
  // failure here never leaves the buttons unwired.
  model.initFrameEvents();
}());
