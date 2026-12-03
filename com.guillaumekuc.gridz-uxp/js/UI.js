// Generic panel behaviour: hover and press styling, tabs, switches, locks,
// and the Perspective Match rows. GridzPanel.ui.init()
// runs once on load.
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

GridzPanel.ui = (function () {
  const DEFAULT_FOV_DEG = 90;
  const DEFAULT_RAY_COUNT = 64;
  const VP_ROW_COUNT = 3;
  // The rows in the guides' order: the left, right and vertical families.
  const VP_NAMES = ['Left', 'Right', 'Vertical'];
  // Tooltip holders, and those whose arrow is on a side (the others have it
  // under the text).
  const TOOLTIP_HOLDERS = '.tooltip, .ltooltip, .tltooltip, .rtooltip, .brtooltip, .trtooltip';
  const SIDE_ARROW_HOLDERS = '.ltooltip, .rtooltip, .brtooltip';
  const TOOLTIP_MARGIN_PX = 4;
  // Arrow triangles (css/layout.css .tipArrow), by the side they point to.
  // Each starts with a 1px band laid over the tooltip's edge: placed right
  // at the edge, UXP's rounding left a 1px gap between arrow and tooltip.
  const ARROWS = {
    down: '<svg class="tipArrow down" viewBox="0 0 10 6"><path d="M0 0 H10 V1 L5 6 L0 1 Z"/></svg>',
    left: '<svg class="tipArrow left" viewBox="0 0 6 10"><path d="M6 0 V10 H5 L0 5 L5 0 Z"/></svg>',
    right: '<svg class="tipArrow right" viewBox="0 0 6 10"><path d="M0 0 H1 L6 5 L1 10 H0 Z"/></svg>',
  };
  // UXP lays a tooltip out a moment after it is shown: measured sooner, it
  // is an empty box at 0, 0.
  const LAYOUT_DELAY_MS = 30;
  let isMouseDown = false;

  function toggleClass(item, className) {
    item.classList.toggle(className);
  }

  function listenForMouseUp() {
    document.addEventListener('mouseup', () => {
      isMouseDown = false;
    });
  }

  function listenToTabs() {
    document.querySelectorAll('.topnav').forEach((item) => {
      item.addEventListener('click', () => {
        const target = document.getElementById(item.getAttribute('target'));
        document.querySelectorAll('.tab').forEach((tab) => tab.classList.add('hidden'));
        if (target) {
          target.classList.remove('hidden');
        }
        document.querySelectorAll('.topnav').forEach((tab) => tab.classList.remove('active'));
        item.classList.add('active');
      });
    });
  }

  function listenForHover(item) {
    item.addEventListener('mouseover', () => item.classList.add('hover'));
    item.addEventListener('mouseout', () => item.classList.remove('hover'));
  }

  function styleInputs() {
    document.querySelectorAll('input').forEach((item) => {
      listenForHover(item);
      item.addEventListener('focus', () => item.classList.add('focus'));
      item.addEventListener('blur', () => item.classList.remove('focus'));
    });
  }

  function styleButtons() {
    document.querySelectorAll('.btn').forEach((item) => {
      listenForHover(item);
      item.addEventListener('mouseout', () => item.classList.remove('hideTooltip'));
      item.addEventListener('click', () => item.classList.add('hideTooltip'));
    });
    document.querySelectorAll('.triggerBtn').forEach((item) => {
      item.addEventListener('mousedown', () => item.classList.add('active'));
      document.addEventListener('mouseup', () => item.classList.remove('active'));
    });
  }

  function cycleClass(item, classNames) {
    const current = classNames.findIndex((className) => item.classList.contains(className));
    if (current === -1) {
      return;
    }

    item.classList.remove(classNames[current]);
    item.classList.add(classNames[(current + 1) % classNames.length]);
  }

  function listenToSwitches() {
    document.querySelectorAll('.switch').forEach((item) => {
      item.addEventListener('click', () => toggleClass(item, 'active'));
    });
    document.querySelectorAll('.switch3').forEach((item) => {
      item.addEventListener('click', () => cycleClass(item, ['a', 'b', 'c']));
    });
    document.querySelectorAll('.switch4').forEach((item) => {
      item.addEventListener('click', () => cycleClass(item, ['a', 'b', 'c', 'd']));
    });
  }

  // A lock disables the inputs it targets. Dragging over several locks with
  // the mouse down toggles each one.
  function toggleLock(item) {
    item.getAttribute('target').split(' ').forEach((targetId) => {
      const target = document.getElementById(targetId);
      target.disabled = !target.disabled;
      toggleClass(target, 'disabled');
    });
    toggleClass(item, 'active');
  }

  function listenToLocks() {
    document.querySelectorAll('.lock').forEach((item) => {
      item.addEventListener('mousedown', () => {
        isMouseDown = true;
        toggleLock(item);
      });
      item.addEventListener('mouseover', () => {
        if (isMouseDown) {
          toggleLock(item);
        }
      });
    });
  }

  // Double-click a label (.resets): the fields it names (data-resets) back to
  // their default, center of vision centered, rotations 0, field of vision
  // 90°. Locked fields (and every field during Grab) are disabled: kept.
  function centeredPx(side) {
    return Math.round(GridzPanel.centeredUnit.toPx(0, side, false));
  }

  function resetField(input) {
    const canvas = GridzPanel.state.canvas;
    if (input.id === 'cvx' || input.id === 'cvy') {
      input.exactPx = centeredPx(input.id === 'cvx' ? canvas.w : canvas.h);
      input.value = 0 + input.unit;
      return;
    }

    if (input.id === 'density') {
      input.value = DEFAULT_RAY_COUNT + input.unit;
      return;
    }

    input.value = (input.id === 'fov' ? DEFAULT_FOV_DEG : 0) + input.unit;
    if (input.id === 'fov') {
      input.dispatchEvent(new Event('change'));
    }
  }

  function resetFields(label) {
    const inputs = label.getAttribute('data-resets').split(' ')
      .map((id) => document.getElementById(id))
      .filter((input) => !input.disabled);
    inputs.forEach(resetField);
    if (inputs.length) {
      inputs[0].dispatchEvent(new CustomEvent('fire'));
    }
  }

  function listenToResets() {
    document.querySelectorAll('.resets').forEach((label) => {
      label.addEventListener('dblclick', () => resetFields(label));
    });
  }

  // One row per vanishing point: its name, its state, a reset button.
  function fillVpRows() {
    let rows = '';
    for (let number = 1; number <= VP_ROW_COUNT; number++) {
      rows += '<div class="vpRow">' +
        `<div id="vpName${number}" class="vpName">${VP_NAMES[number - 1]}</div>` +
        `<div id="vpState${number}" class="vpState"></div>` +
        `<div role="button" id="vpReset${number}" class="btn reset triggerBtn tltooltip" data-vp="${number}">&#8634;` +
        '<span class="tooltiptext">Puts its two guide lines back where they started.</span></div>' +
        '</div>';
    }
    document.querySelector('#vpRows').innerHTML = rows;
  }

  // How far to move a box so it fits in [margin, size - margin] (left edge
  // first when it is too big).
  function shiftInside(start, end, size) {
    if (start < TOOLTIP_MARGIN_PX || end - start > size - 2 * TOOLTIP_MARGIN_PX) {
      return TOOLTIP_MARGIN_PX - start;
    }
    if (end > size - TOOLTIP_MARGIN_PX) {
      return size - TOOLTIP_MARGIN_PX - end;
    }

    return 0;
  }

  // The panel window clips what goes past it: on hover, the tooltip is moved
  // back inside. The arrow slides back along its edge to keep pointing at
  // the button; moved across the arrow's direction, it would point at
  // nothing, so it is hidden.
  function fitTooltip(holder) {
    const text = holder.querySelector('.tooltiptext');
    if (!text) {
      return;
    }

    text.style.setProperty('--tipX', '0px');
    text.style.setProperty('--tipY', '0px');
    text.classList.remove('noArrow');
    const box = text.getBoundingClientRect();
    const shiftX = shiftInside(box.left, box.right, document.documentElement.clientWidth);
    const shiftY = shiftInside(box.top, box.bottom, document.documentElement.clientHeight);
    const isSideArrow = holder.matches(SIDE_ARROW_HOLDERS);
    text.style.setProperty('--tipX', shiftX + 'px');
    text.style.setProperty('--tipY', shiftY + 'px');
    text.style.setProperty('--arrowShiftX', isSideArrow ? '0px' : -shiftX + 'px');
    text.style.setProperty('--arrowShiftY', isSideArrow ? -shiftY + 'px' : '0px');
    if ((isSideArrow && shiftX) || (!isSideArrow && shiftY)) {
      text.classList.add('noArrow');
    }
  }

  function keepTooltipsInside() {
    document.addEventListener('mouseover', (event) => {
      const holder = event.target.closest && event.target.closest(TOOLTIP_HOLDERS);
      if (holder && !holder.contains(event.relatedTarget)) {
        setTimeout(() => fitTooltip(holder), LAYOUT_DELAY_MS);
      }
    });
  }

  // UXP draws the CSS border triangle (::after) as a square: each tooltip
  // gets an SVG arrow on the side facing its holder.
  function addArrows() {
    document.querySelectorAll(TOOLTIP_HOLDERS).forEach((holder) => {
      const text = holder.querySelector('.tooltiptext');
      if (!text || text.querySelector('.tipArrow')) {
        return;
      }

      let side = 'down';
      if (holder.matches('.ltooltip')) {
        side = 'right';
      } else if (holder.matches('.rtooltip, .brtooltip')) {
        side = 'left';
      }
      text.insertAdjacentHTML('beforeend', ARROWS[side]);
    });
  }

  function init() {
    // Theme: css/themes.css follows Photoshop's (prefers-color-scheme);
    // flyout menu: manifest.json and host.js.
    GridzPanel.numInput.init();
    GridzPanel.dropdown.init();
    fillVpRows();
    listenForMouseUp();
    listenToTabs();
    styleInputs();
    styleButtons();
    addArrows();
    keepTooltipsInside();
    listenToSwitches();
    listenToLocks();
    listenToResets();
  }

  return { init };
}());
