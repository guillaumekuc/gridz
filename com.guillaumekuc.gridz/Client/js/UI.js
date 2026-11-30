// Generic panel behaviour: hover and press styling, tabs, switches, locks,
// the flyout menu and the Perspective Match buttons. GridzPanel.ui.init()
// runs once on load.
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

GridzPanel.ui = (function () {
  const RAY_DENSITIES = [
    { id: '108Rays', label: 'Denser', rayCount: 108 },
    { id: '72Rays', label: 'Dense', rayCount: 72 },
    { id: '48Rays', label: 'Light', rayCount: 48 },
    { id: '32Rays', label: 'Lighter', rayCount: 32 },
  ];
  const DEFAULT_FOV_DEG = 90;
  const MORE_PRODUCTS_URL = 'https://gumroad.com/guillaumekuc';
  const MATCH_TOOLTIP = 'Takes a one-point path (the vanishing point) or two two-point paths (its guide lines).';
  const MATCH_SLOTS = [
    { slot: 'first', id: 'LVP', label: 'Left Vanishing Point', side: 'left' },
    { slot: 'second', id: 'TVP', label: 'Top Vanishing Point', side: 'top' },
    { slot: 'third', id: 'RVP', label: 'Right Vanishing Point', side: 'right' },
  ];
  // Tooltip holders, and those whose arrow is on a side (the others have it
  // under the text).
  const TOOLTIP_HOLDERS = '.tooltip, .ltooltip, .tltooltip, .rtooltip, .brtooltip, .trtooltip';
  const SIDE_ARROW_HOLDERS = '.ltooltip, .rtooltip, .brtooltip';
  const TOOLTIP_MARGIN_PX = 4;
  let isMouseDown = false;
  let storedVisibilityState;

  function host() {
    return GridzPanel.host;
  }

  function evalHost(script) {
    host().evalScript(script);
  }

  function flyoutXml(checkedId) {
    const densities = RAY_DENSITIES.map((density) =>
      `<MenuItem Id="${density.id}" Label="${density.label}" Enabled="true" ` +
      `Checked="${density.id === checkedId}"/>`,
    ).join('');

    return '<Menu>' + densities +
      '<MenuItem Label="---" />' +
      '<MenuItem Id="more" Label="More Products" Enabled="true" Checked="false" />' +
      '<MenuItem Label="---" />' +
      '<MenuItem Id="version" Label="Version : 1.0" Enabled="false" Checked="false" />' +
      '</Menu>';
  }

  function onFlyoutMenuClicked(event) {
    const menuId = event.data.menuId;
    const density = RAY_DENSITIES.find((candidate) => candidate.id === menuId);
    if (menuId === 'more') {
      host().openURLInDefaultBrowser(MORE_PRODUCTS_URL);
      return;
    }
    if (!density) {
      return;
    }

    host().setPanelFlyoutMenu(flyoutXml(density.id));
    evalHost('Gridz.setRayCount(' + density.rayCount + ')');
    GridzPanel.model.syncVars();
    evalHost('Gridz.update()');
  }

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
      item.addEventListener('focusout', () => item.classList.remove('focus'));
    });
  }

  function styleButtons() {
    document.querySelectorAll('button').forEach((item) => {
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

  function isAnyMatchButtonActive() {
    return Array.from(document.querySelectorAll('.vpMatch'))
      .some((button) => button.classList.contains('active'));
  }

  // The first vanishing point picked: keep the user's tool, switch to the pen.
  function activateMatchButton(item) {
    if (!isAnyMatchButtonActive()) {
      evalHost('Gridz.storeTool()');
      GridzPanel.model.debug('current tool stored');
      evalHost("Gridz.selectTool('penTool')");
      GridzPanel.model.debug("current tool set to 'penTool'");
      document.querySelector('#visibility').classList.add('active');
    }
    document.querySelectorAll('.vpMatch').forEach((button) => button.classList.remove('active'));
    item.classList.add('active');
  }

  function onMatchButtonClick(item) {
    GridzPanel.state.isPerspectiveMatchClicked = true;
    if (item.classList.contains('active')) {
      item.classList.remove('active');
      evalHost('Gridz.restoreTool()');
      GridzPanel.model.debug('user tool restored');
    } else {
      activateMatchButton(item);
    }
    GridzPanel.model.vpMatch();
  }

  function listenToMatchButtons() {
    document.querySelectorAll('.vpMatch').forEach((item) => {
      listenForHover(item);
      item.addEventListener('click', () => onMatchButtonClick(item));
    });
    document.querySelectorAll('.clear').forEach((item) => {
      listenForHover(item);
      item.addEventListener('click', () => GridzPanel.model.clearVPMatch(item));
    });
  }

  function fillMatchSlots() {
    MATCH_SLOTS.forEach((slot) => {
      document.querySelector('#' + slot.slot + 'Slot').innerHTML =
        `<button id="${slot.id}" class="submitSwitch vpMatch side-${slot.side} tooltip">${slot.label}` +
        `<span class="tooltiptext">${MATCH_TOOLTIP}</span></button>`;
      document.querySelector('#' + slot.slot + 'SlotClear').innerHTML =
        `<button id="${slot.id}clear" class="ml2 clear triggerBtn tltooltip">` +
        '<span class="tooltiptext">Clears the slot.</span></button>';
    });
  }

  // Back on the settings tab: the user's tool back, the grid shown again if
  // it was visible before Perspective Match hid it.
  function onSettingsTab() {
    const visibility = document.querySelector('#visibility');
    GridzPanel.model.stopLive();
    evalHost('Gridz.hideGuides()');
    evalHost('Gridz.restoreTool()');
    if (storedVisibilityState === false) {
      visibility.classList.remove('active');
    } else if (storedVisibilityState === true) {
      visibility.classList.add('active');
    }
    if (!GridzPanel.state.isPerspectiveMatchClicked) {
      return;
    }

    evalHost('Gridz.deselectMatchPaths()');
    if (!visibility.classList.contains('active')) {
      evalHost('Gridz.revealGrid()');
    }
    GridzPanel.state.isPerspectiveMatchClicked = false;
  }

  function onPerspectiveMatchTab() {
    const active = MATCH_SLOTS.find((slot) =>
      document.querySelector('#' + slot.id).classList.contains('active'),
    );
    storedVisibilityState = document.querySelector('#visibility').classList.contains('active');
    if (!active) {
      return;
    }

    evalHost("Gridz.selectMatchPath('" + active.id.charAt(0).toLowerCase() + "VP')");
    GridzPanel.state.isPerspectiveMatchClicked = true;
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
        fitTooltip(holder);
      }
    });
  }

  function init() {
    GridzPanel.theme.init();
    GridzPanel.numInput.init();
    host().setPanelFlyoutMenu(flyoutXml('72Rays'));
    host().addEventListener('com.adobe.csxs.events.flyoutMenuClicked', onFlyoutMenuClicked);
    fillMatchSlots();
    listenForMouseUp();
    listenToTabs();
    styleInputs();
    styleButtons();
    keepTooltipsInside();
    listenToSwitches();
    listenToLocks();
    listenToResets();
    listenToMatchButtons();
    document.querySelector('#settingsBtn').addEventListener('click', onSettingsTab);
    document.querySelector('#perspMatchBtn').addEventListener('click', onPerspectiveMatchTab);
  }

  return { init };
}());
