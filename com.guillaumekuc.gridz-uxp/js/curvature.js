// The Curvature field (docs/05-curvilinear-perspective.md): 0 % draws
// straight lines (k = 1), 50 % circles (stereographic, k = ½), 100 % the
// equidistant fisheye (k = 0). It sets how far the field of vision can go
// (past 180° from 50 %), how the focal length reads (the same focal
// distance R: frame / 2·g_k(FoV/2)), and Persp. Match, which needs straight
// lines: on a curved grid its tab says so in place of its controls (a
// disabled tab only looked dim and ignored the click). The host gets it with
// the other values (model.sendVars).
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

GridzPanel.curvature = (function () {
  const STRAIGHT_FOV_MAX_DEG = 180;
  // A whole turn would put the whole sphere on one ring: stop a degree short.
  const CURVED_FOV_MAX_DEG = 359;
  // Same limits as core/curves.js.
  const EQUIDISTANT_K = 1e-6;
  const STRAIGHT_K = 0.9995;

  function element(selector) {
    return document.querySelector(selector);
  }

  function percent() {
    const value = parseInt(element('#curvature').value);

    return isNaN(value) ? 0 : Math.max(0, Math.min(100, value));
  }

  function curveK() {
    return 1 - percent() / 100;
  }

  function isCurved() {
    return curveK() < STRAIGHT_K;
  }

  // g_k(θ): tan θ when straight.
  function radial(theta) {
    const factor = curveK();
    if (factor < EQUIDISTANT_K) {
      return theta;
    }

    return Math.tan(factor * theta) / factor;
  }

  function radialInverse(distance) {
    const factor = curveK();
    if (factor < EQUIDISTANT_K) {
      return distance;
    }

    return Math.atan(factor * distance) / factor;
  }

  function maxFovDegrees() {
    const factor = curveK();
    if (!isCurved()) {
      return STRAIGHT_FOV_MAX_DEG;
    }
    if (factor <= 0.5) {
      return CURVED_FOV_MAX_DEG;
    }

    return Math.min(CURVED_FOV_MAX_DEG, Math.floor(STRAIGHT_FOV_MAX_DEG / factor));
  }

  // The field of vision kept within what this curvature can show; a value
  // past it is brought back and the focal length follows (its change event).
  function limitFov() {
    const fov = element('#fov');
    const maximum = maxFovDegrees();
    fov.max = String(maximum);
    if (parseInt(fov.value) > maximum) {
      fov.value = maximum + fov.unit;
    }
    fov.dispatchEvent(new Event('change'));
  }

  // Persp. Match's controls, or the notice that it needs Curvature 0 %. A
  // grid turned straight under the notice (undo, another document) goes
  // back to Settings: the tab never opened, so it has no guides to show.
  function showMatchAvailability() {
    const tab = element('#perspMatch');
    const notice = element('#curvedNotice');
    const isNoticeShown = !notice.classList.contains('hidden');
    notice.classList.toggle('hidden', !isCurved());
    Array.prototype.forEach.call(tab.children, (child) => {
      if (child !== notice) {
        child.classList.toggle('matchCurvedOff', isCurved());
      }
    });
    if (isNoticeShown && !isCurved() && !tab.classList.contains('hidden')) {
      element('#settingsBtn').click();
    }
  }

  function apply() {
    limitFov();
    showMatchAvailability();
  }

  // The value a grid read back carries (none: a straight grid).
  function show(value) {
    const field = element('#curvature');
    field.value = (value === undefined || value === '' ? 0 : parseInt(value)) + field.unit;
    apply();
  }

  function init() {
    element('#curvature').addEventListener('change', apply);
  }

  return { percent, isCurved, radial, radialInverse, apply, show, init };
}());
