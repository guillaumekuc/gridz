// Panel entry point: the bridge to Photoshop, debug settings, and what each
// button and host event does. Three ways to change the grid: panel values
// (update), Grab (move one handle with the pen), Perspective Match (drag
// guide lines toward 1, 2 or 3 vanishing points).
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
  model.initDensity();
  listen('#density', 'input', model.draftDensity);
  listen('#density', 'change', model.updateDensity);
  listen('#density', 'fire', model.updateDensity);
  listen('#match', 'click', model.perspMatch);
  // Persp. Match: the guides are the only input, shown as the tab opens.
  listen('#perspMatchBtn', 'click', model.openMatch);
  listen('#settingsBtn', 'click', model.closeMatch);
  listen('#vpCount', 'change', model.setMatchCount);
  listen('#centerMode', 'change', model.setCenterMode);
  listen('#vpRows', 'click', model.resetGuide);
  listen('#preview', 'click', model.togglePreview);
  listen('#cancelMatch', 'click', model.cancelMatch);
  listen('#grabBtn', 'click', model.grab);
  GridzPanel.dragGrab.init();

  listen('#visibility', 'click', model.hideRevealGrid);
  listen('#delete', 'click', model.del);
  listen('.print', 'click', model.print);

  // Sent by the [Gridz] menu scripts, which the user can bind to shortcuts.
  GridzPanel.host.addEventListener('gridzGrab', model.distantGrab);
  GridzPanel.host.addEventListener('gridzVisibilityToggle', model.distantHideRevealGrid);
  GridzPanel.host.addEventListener('gridzPrint', model.print);

  // Crop, resize, rotate: the values follow the new frame. Last, so a
  // failure here never leaves the buttons unwired.
  model.initFrameEvents();
}());
