// Loaded before js/host.js when smoke.js serves the UXP panel to Chrome:
// UXP's require() for the plugin's own modules (a small CommonJS loader over
// synchronous requests), 'photoshop' as the golden test's UXP stub and 'uxp'
// as a recorder. window.smoke exposes them to the test.
(function () {
  const cache = new Map();
  const smoke = { listeners: [], entrypoints: null, opened: null };

  function load(pathname) {
    if (cache.has(pathname)) {
      return cache.get(pathname).exports;
    }

    const request = new XMLHttpRequest();
    request.open('GET', pathname, false);
    request.send();
    if (request.status !== 200) {
      throw new Error(`require: ${pathname} answered ${request.status}`);
    }
    const module = { exports: {} };
    cache.set(pathname, module);
    const base = window.location.origin + pathname;
    const factory = new Function('module', 'exports', 'require',
      `${request.responseText}\n//# sourceURL=${pathname}`);
    factory(module, module.exports, (name) => requireFrom(name, base));

    return module.exports;
  }

  function requireFrom(name, base) {
    if (name === 'photoshop') {
      return smoke.stub.photoshopModule;
    }
    if (name === 'uxp') {
      return smoke.uxp;
    }

    return load(new URL(name, base).pathname);
  }

  smoke.stub = load('/test/golden/uxpStub.js').createUxpStub({ width: 1920, height: 1080 });
  smoke.stub.photoshopModule.action.addNotificationListener = (names, listener) => {
    smoke.listeners.push({ names, listener });
  };
  smoke.uxp = {
    entrypoints: { setup: (config) => {
      // As UXP 6 (Photoshop 24): a panel needs create or show.
      Object.values(config.panels || {}).forEach((panel) => {
        if (!panel.create && !panel.show) {
          throw new Error("entrypoints.panels.{panel} should contain either of 'create' or 'show'.");
        }
      });
      smoke.entrypoints = config;
    } },
    shell: { openExternal: (url) => { smoke.opened = url; } },
  };
  // The host theme UXP gives as CSS variables (Photoshop's dark theme).
  document.documentElement.style.setProperty('--uxp-host-background-color', '#535353');
  document.documentElement.style.setProperty('--uxp-host-text-color', '#f0f0f0');
  document.documentElement.style.setProperty('--uxp-host-font-size', '11px');
  // UXP's own UI font stands in for Chrome's serif default.
  const font = document.createElement('style');
  font.textContent = "* { font-family: 'Segoe UI', sans-serif; }";
  document.head.appendChild(font);
  window.smoke = smoke;
  window.require = (name) => requireFrom(name, window.location.href);
}());
