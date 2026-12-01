// Generic panel behaviour: hover and press styling, tabs, switches, locks,
// the flyout menu and the Perspective Match rows. GridzPanel.ui.init()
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
  const VP_ROW_COUNT = 3;
  // Tooltip holders, and those whose arrow is on a side (the others have it
  // under the text).
  const TOOLTIP_HOLDERS = '.tooltip, .ltooltip, .tltooltip, .rtooltip, .brtooltip, .trtooltip';
  const SIDE_ARROW_HOLDERS = '.ltooltip, .rtooltip, .brtooltip';
  const TOOLTIP_MARGIN_PX = 4;
  let isMouseDown = false;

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

  // One row per vanishing point: its name, its state, a reset button.
  function fillVpRows() {
    let rows = '';
    for (let number = 1; number <= VP_ROW_COUNT; number++) {
      rows += `<div id="vpName${number}" class="vpName vp${number}">VP ${number}</div>` +
        `<div id="vpState${number}" class="vpState"></div>` +
        `<button id="vpReset${number}" class="reset triggerBtn tltooltip" data-vp="${number}">&#8634;` +
        '<span class="tooltiptext">Puts its two guide lines back where they started.</span></button>';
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
        fitTooltip(holder);
      }
    });
  }

  function init() {
    GridzPanel.theme.init();
    GridzPanel.numInput.init();
    host().setPanelFlyoutMenu(flyoutXml('72Rays'));
    host().addEventListener('com.adobe.csxs.events.flyoutMenuClicked', onFlyoutMenuClicked);
    fillVpRows();
    listenForMouseUp();
    listenToTabs();
    styleInputs();
    styleButtons();
    keepTooltipsInside();
    listenToSwitches();
    listenToLocks();
    listenToResets();
  }

  return { init };
}());
