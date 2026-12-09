// Generic panel behaviour: hover and press styling, tabs, switches, locks,
// and the Perspective Match rows. GridzPanel.ui.init()
// runs once on load.
/* exported GridzPanel */
var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});

GridzPanel.ui = (function () {
  const DEFAULT_FOV_DEG = 90;
  const DEFAULT_RAY_COUNT = 64;
  const VP_ROW_COUNT = 3;
  // The rows in the guides' order: the left, right and vertical families.
  const VP_NAMES = ['Left', 'Right', 'Vertical'];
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
      const target = /** @type {PanelControl} */ (document.getElementById(targetId));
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
    if (input.id === 'fov' || input.id === 'curvature') {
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
    GridzPanel.tooltip.init();
    listenToSwitches();
    listenToLocks();
    listenToResets();
  }

  return { init };
}());
