// Drag grab (the second, cyan Grab button): press it and drag. The mouse
// delta, read along and across the horizon (turned by rz), turns ry and rx
// at a constant rate, previewed as drafts, committed at release. Maths:
// docs/06-grab-drag.md.
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

GridzPanel.dragGrab = (function () {
  const DEGREES_PER_PX = 0.25;
  const FINE_FACTOR = 0.2;
  let press = null;

  function element(selector) {
    return document.querySelector(selector);
  }

  function toRadians(degrees) {
    return degrees * Math.PI / 180;
  }

  // Back into [-180, 180].
  function wrapDegrees(degrees) {
    return ((degrees + 180) % 360 + 360) % 360 - 180;
  }

  // start: { rx, ry, rz } in degrees; delta: screen px since the press (y
  // down); locks: { x, y } true when that field is locked. The grid follows
  // the mouse: along the horizon turns ry (lVP and rVP slide with it),
  // across it turns rx (the horizon moves with it). rz never changes.
  function rotationAfterDrag(start, delta, isFine, locks) {
    const rate = DEGREES_PER_PX * (isFine ? FINE_FACTOR : 1);
    const roll = toRadians(start.rz);
    const along = delta.x * Math.cos(roll) + delta.y * Math.sin(roll);
    const across = -delta.x * Math.sin(roll) + delta.y * Math.cos(roll);

    return {
      rx: locks.x ? start.rx : wrapDegrees(start.rx + rate * across),
      ry: locks.y ? start.ry : wrapDegrees(start.ry + rate * along),
    };
  }

  function fieldDegrees(id) {
    return parseInt(element('#' + id).value) || 0;
  }

  function showDegrees(id, degrees) {
    const field = element('#' + id);
    field.value = Math.round(degrees) + field.getAttribute('unit');
  }

  function onPress(event) {
    if (GridzPanel.state.isInGrabMode || event.button !== 0) {
      return;
    }

    event.preventDefault();
    press = {
      x: event.clientX,
      y: event.clientY,
      rx: fieldDegrees('rx'),
      ry: fieldDegrees('ry'),
      rz: fieldDegrees('rz'),
      locks: { x: element('#rx').disabled, y: element('#ry').disabled },
      shown: '',
    };
    element('#dragGrabBtn').classList.add('active', 'hideTooltip');
  }

  function onMove(event) {
    if (press === null) {
      return;
    }

    const next = rotationAfterDrag(press, { x: event.clientX - press.x, y: event.clientY - press.y },
      event.shiftKey, press.locks);
    const shown = Math.round(next.rx) + ',' + Math.round(next.ry);
    if (shown === press.shown) {
      return;
    }

    press.shown = shown;
    showDegrees('rx', next.rx);
    showDegrees('ry', next.ry);
    GridzPanel.model.draft();
  }

  // Released: the full grid, replacing the drafts in one history step.
  function onRelease() {
    if (press === null) {
      return;
    }

    const isMoved = press.shown !== '';
    press = null;
    element('#dragGrabBtn').classList.remove('active', 'hideTooltip');
    if (isMoved) {
      GridzPanel.model.update();
    }
  }

  function init() {
    element('#dragGrabBtn').addEventListener('mousedown', onPress);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onRelease);
  }

  return { init, rotationAfterDrag };
}());
