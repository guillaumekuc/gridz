// Number inputs (.numInput): type a value in %, px, °, rad or mm, or drag
// sideways to scrub it. Each fires 'scrub' while the value is dragged and
// 'fire' when the user is done.
//
// UXP draws <input> as a native text field: it takes the mouse (a drag
// selects its text, so it never scrubbed), sits above every HTML element
// whatever the z-index (tooltips went behind it) and adds a rectangular
// frame of its own. So each input is shown as a plain div (.numField, right
// after it) that scrubs; a click without a drag swaps the input in to type,
// and leaving it swaps the div back. The input keeps the value: writing
// input.value updates the div.
/* exported GridzPanel */
var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});

GridzPanel.numInput = (function () {
  const ENTER_KEY = 13;
  const CENTER_INPUT_CHARS = /[0-9/+/\-/%/p/x/ /\.]+/;
  const ANGLE_INPUT_CHARS = /[0-9/+/\-/°/r/a/d/ /\.]+/;
  const MILLIMETRE_INPUT_CHARS = /[0-9/+/\-/m/ ]+/;
  const COUNT_INPUT_CHARS = /[0-9]+/;
  const DIGITS_ONLY = /^[0-9]+$/;
  const PERCENT_VALUE = /^[-\+]?[0-9]*\.?[0-9]+[ ]?%?$/;
  const PIXEL_VALUE = /^[-\+]?[0-9]+[ ]?px?$/;
  const RADIAN_VALUE = /^[-\+]*[0-9]+\.?[0-9]*[ ]?rad$/;
  const WHOLE_DEGREE_VALUE = /^[-\+]*[0-9]*[ ]?°?$/;
  const MILLIMETRE_VALUE = /^[-\+]*[0-9]*,?[0-9]*[ ]?mm?$/;
  const DECIMAL_DEGREE_VALUE = /^[-\+]*[0-9]*\.?[0-9]*[ ]?°?$/;
  const DEFAULT_FOV_DEG = 90;
  const DEFAULT_RAY_COUNT = 64;

  function allowedChars(item) {
    if (item.id === 'density') {
      return COUNT_INPUT_CHARS;
    }
    if (item.unit === ' %') {
      return CENTER_INPUT_CHARS;
    }
    if (item.unit === '°') {
      return ANGLE_INPUT_CHARS;
    }
    if (item.unit === ' mm') {
      return MILLIMETRE_INPUT_CHARS;
    }

    return undefined;
  }

  function toDegrees(radians) {
    return radians * 180 / Math.PI;
  }

  // cvx and cvy read as a centered percentage (centeredUnit.js); a value in
  // px is shown as one, and kept exact in item.exactPx for the model.
  function interpretCenterOfVision(item, side, isUp) {
    const value = item.value.trim();
    delete item.exactPx;
    if (PIXEL_VALUE.test(value)) {
      item.exactPx = parseInt(value);
      item.value = Math.round(GridzPanel.centeredUnit.fromPx(item.exactPx, side, isUp)) + item.unit;
      return;
    }
    if (PERCENT_VALUE.test(value)) {
      item.value = Math.round(parseFloat(value)) + item.unit;
      return;
    }

    item.value = 0 + item.unit;
  }

  function interpretFov(item) {
    if (RADIAN_VALUE.test(item.value)) {
      item.value = toDegrees(parseFloat(item.value)) + item.unit;
      document.querySelector('#fov').dispatchEvent(new Event('change'));
      return;
    }
    if (WHOLE_DEGREE_VALUE.test(item.value)) {
      item.value = parseInt(item.value) + item.unit;
      return;
    }

    item.value = DEFAULT_FOV_DEG + item.unit;
    item.dispatchEvent(new Event('change'));
  }

  function interpretFocalLength(item) {
    const fovInput = /** @type {PanelControl} */ (document.querySelector('#fov'));
    if (MILLIMETRE_VALUE.test(item.value)) {
      item.value = parseInt(item.value) + item.unit;
      return;
    }

    fovInput.value = DEFAULT_FOV_DEG + fovInput.unit;
    fovInput.dispatchEvent(new Event('change'));
  }

  function clampedDegrees(item, degrees) {
    if (degrees > item.max) {
      return item.max;
    }
    if (degrees < item.min) {
      return item.min;
    }

    return degrees;
  }

  function interpretRotation(item) {
    if (DECIMAL_DEGREE_VALUE.test(item.value)) {
      item.value = parseInt(item.value) + item.unit;
      return;
    }
    if (RADIAN_VALUE.test(item.value)) {
      item.value = clampedDegrees(item, toDegrees(parseFloat(item.value))) + item.unit;
      return;
    }

    item.value = 0 + item.unit;
  }

  // Subdivisions (#density): an even count within the field's range, 64 when
  // unreadable.
  function interpretDensity(item) {
    const count = parseInt(item.value);
    const even = 2 * Math.round(clampIntoRange(item, isNaN(count) ? DEFAULT_RAY_COUNT : count) / 2);
    item.value = even + item.unit;
  }

  // Curvature: a whole percentage from 0 to 100, 0 when unreadable.
  function interpretCurvature(item) {
    const value = parseInt(item.value);
    item.value = (isNaN(value) ? 0 : clampIntoRange(item, value)) + item.unit;
    item.dispatchEvent(new Event('change'));
  }

  // Strategy per input: how a typed value reads.
  const interpreters = {
    cvx: (item) => interpretCenterOfVision(item, GridzPanel.state.canvas.w, false),
    cvy: (item) => interpretCenterOfVision(item, GridzPanel.state.canvas.h, true),
    fov: interpretFov,
    fLength: interpretFocalLength,
    rx: interpretRotation,
    ry: interpretRotation,
    rz: interpretRotation,
    density: interpretDensity,
    curvature: interpretCurvature,
  };

  function interpretValue(item) {
    if (DIGITS_ONLY.test(item.value) && item.id !== 'density' && item.id !== 'curvature') {
      item.value = parseInt(item.value) + item.unit;
    } else if (interpreters[item.id]) {
      interpreters[item.id](item);
    }

    item.value = parseInt(item.value) + item.unit;
  }

  function fireEvent(item) {
    item.dispatchEvent(new CustomEvent('fire'));
  }

  // Scrubbing past either end of an .infinite input (angles) comes back in
  // from the other end.
  function wrapIntoRange(item, value) {
    let wrapped = value;
    while (item.max && wrapped > item.max) {
      wrapped = parseInt(wrapped) - item.range;
    }
    while (item.max && wrapped < item.min) {
      wrapped = parseInt(wrapped) + item.range;
    }

    return wrapped;
  }

  function clampIntoRange(item, value) {
    if (item.max && value > item.max) {
      return item.max;
    }
    if (item.min && value < item.min) {
      return item.min;
    }

    return value;
  }

  function scrubbedValue(item, clientX) {
    const value = item.mouseDownValue + (clientX - item.mouseDownX) * item.step;
    if (item.classList.contains('infinite')) {
      return wrapIntoRange(item, value);
    }

    return clampIntoRange(item, value);
  }

  function onScrub(item, event) {
    if (item.isMouseDown !== true) {
      return;
    }

    item.parentNode.classList.add('hideTooltip');
    item.classList.add('isMoving');
    item.isMouseMoving = true;
    const previous = item.value;
    item.value = scrubbedValue(item, event.clientX) + item.unit;
    item.dispatchEvent(new Event('change'));
    if (item.value !== previous) {
      item.dispatchEvent(new CustomEvent('scrub'));
    }
  }

  function onScrubEnd(item) {
    if (item.isMouseDown !== true) {
      return;
    }

    item.parentNode.classList.remove('hideTooltip');
    item.isMouseDown = false;
    item.classList.remove('isMoving');
    if (item.isMouseMoving === true) {
      item.isMouseMoving = false;
      item.dispatchEvent(new Event('change'));
      fireEvent(item);
      return;
    }
    startTyping(item);
  }

  // The input in place of its div, focused with its text selected (UXP
  // focuses a field only once it is laid out: a tick later).
  function startTyping(item) {
    item.classList.add('typing');
    item.numField.classList.add('typing');
    setTimeout(() => {
      item.focus();
      item.select();
    }, 0);
  }

  function stopTyping(item) {
    item.classList.remove('typing');
    item.numField.classList.remove('typing');
  }

  // The div shown for the input, kept in step with input.value (also when
  // the model writes it).
  function addField(item) {
    const field = document.createElement('div');
    // className, not classList: UXP's classList does not spread.
    field.className = item.className.replace('numInput', 'numField');
    item.parentNode.insertBefore(field, item.nextSibling);
    item.numField = field;
    let prototype = Object.getPrototypeOf(item);
    let native = null;
    while (prototype && !native) {
      native = Object.getOwnPropertyDescriptor(prototype, 'value');
      prototype = Object.getPrototypeOf(prototype);
    }
    Object.defineProperty(item, 'value', {
      configurable: true,
      get() {
        return native.get.call(this);
      },
      set(value) {
        native.set.call(this, value);
        field.textContent = native.get.call(this);
      },
    });
    item.addEventListener('input', () => {
      field.textContent = item.value;
    });
  }

  function setUpState(item) {
    addField(item);
    item.isMouseDown = false;
    item.isMouseMoving = false;
    item.isEnterDown = false;
    item.mouseDownX = 0;
    item.mouseDownValue = 0;
    // A step attribute scrubs by that much per pixel (2 keeps a count even).
    item.step = parseInt(item.getAttribute('step')) || 1;
    item.min = item.getAttribute('min') || {};
    item.max = item.getAttribute('max') || {};
    item.range = parseInt(item.max) - parseInt(item.min);
    item.unit = item.getAttribute('unit') || '';
    item.value = item.value + item.unit;
  }

  function listenForTyping(item) {
    item.addEventListener('keypress', (event) => {
      if (!allowedChars(item).test(event.key)) {
        event.preventDefault();
      }
    });
    // focus and blur, not focusin and focusout: UXP fires only these.
    item.addEventListener('focus', () => item.select());
    item.addEventListener('blur', () => {
      interpretValue(item);
      stopTyping(item);
      fireEvent(item);
    });
    // Enter leaves the field on keyup, not keydown: blurring on keydown handed
    // the rest of the key to Photoshop, which ran Enter on the document too
    // (stroked the selected Gridz path with a painting tool active). The whole
    // key stays in the panel: keydown is swallowed, keyup blurs.
    item.addEventListener('keydown', (event) => {
      if (event.keyCode !== ENTER_KEY) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      item.isEnterDown = true;
    });
    item.addEventListener('keyup', (event) => {
      if (event.keyCode !== ENTER_KEY || item.isEnterDown !== true) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      item.isEnterDown = false;
      item.blur();
    });
    item.addEventListener('change', () => {
      const value = parseInt(item.value);
      const clamped = clampIntoRange(item, value);
      if (clamped === value || isNaN(value)) {
        return;
      }

      item.value = clamped + item.unit;
    });
  }

  function listenForScrubbing(item) {
    const field = item.numField;
    field.addEventListener('mousedown', (event) => {
      if (item.disabled || event.button > 0) {
        return;
      }

      item.isMouseDown = true;
      item.mouseDownX = event.clientX;
      item.mouseDownValue = parseInt(item.value);
      event.preventDefault();
    });
    document.addEventListener('mousemove', (event) => onScrub(item, event));
    document.addEventListener('mouseup', () => onScrubEnd(item));
    field.addEventListener('contextmenu', (event) => event.preventDefault(), false);
  }

  // Field of view and focal length are one value: while one is edited, the
  // other is greyed out.
  function linkFovAndFocalLength() {
    const pairs = [['#fov', '#fLength'], ['#fLength', '#fov']];
    pairs.forEach(([edited, other]) => {
      document.querySelector(edited).addEventListener('focus', () => {
        document.querySelector(other).classList.add('disabled');
      });
      document.querySelector(edited).addEventListener('blur', () => {
        document.querySelector(other).classList.remove('disabled');
      });
    });
  }

  function init() {
    document.querySelectorAll('.numInput').forEach((item) => {
      setUpState(item);
      listenForTyping(item);
      listenForScrubbing(item);
    });
    linkFovAndFocalLength();
  }

  return { init };
}());
