// Tooltips, all in one place. Each holder (.tooltip and the classes below)
// keeps its text in a hidden .tooltiptext; this file shows it in one layer,
// the last element of <body>, drawn on top of every HTML element (drawn
// inside their holders, tooltips went behind later ones whatever the
// z-index). Placed on the holder's side (above: .tooltip, .tltooltip,
// .trtooltip; left: .ltooltip; right: .rtooltip, .brtooltip), else the
// opposite side, else the two others: the first where it does not cross the
// panel's edges; slid along the edge, its arrow on the holder's middle.
// A holder with .hideTooltip shows none (scrub, open dropdown, drag grab,
// a click on a button: set by their own scripts).
/* exported GridzPanel */
var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});

GridzPanel.tooltip = (function () {
  const HOLDERS = '.tooltip, .ltooltip, .tltooltip, .rtooltip, .brtooltip, .trtooltip';
  const SIDE_BY_HOLDER = { ltooltip: 'left', rtooltip: 'right', brtooltip: 'right' };
  // Sides tried in order after the holder's own one.
  const FALLBACKS = {
    above: ['below', 'right', 'left'],
    below: ['above', 'right', 'left'],
    left: ['right', 'above', 'below'],
    right: ['left', 'above', 'below'],
  };
  const SHOW_DELAY_MS = 1000;
  const GAP_PX = 6;
  const MARGIN_PX = 4;
  const ARROW_HALF_PX = 5;
  // Arrow triangles, by the side of the tooltip they stick out of. Each
  // starts with a 1px band laid over the tooltip's edge: placed right at
  // the edge, UXP's rounding left a 1px gap between arrow and tooltip.
  const ARROWS = {
    above: '<svg class="tipArrow down" viewBox="0 0 10 6"><path d="M0 0 H10 V1 L5 6 L0 1 Z"/></svg>',
    below: '<svg class="tipArrow up" viewBox="0 0 10 6"><path d="M0 6 H10 V5 L5 0 L0 5 Z"/></svg>',
    left: '<svg class="tipArrow right" viewBox="0 0 6 10"><path d="M0 0 H1 L6 5 L1 10 H0 Z"/></svg>',
    right: '<svg class="tipArrow left" viewBox="0 0 6 10"><path d="M6 0 V10 H5 L0 5 L5 0 Z"/></svg>',
  };
  let layer = null;
  let hovered = null;
  let showTimer = null;

  function holderSide(holder) {
    const name = Object.keys(SIDE_BY_HOLDER).find((className) => holder.classList.contains(className));

    return name ? SIDE_BY_HOLDER[name] : 'above';
  }

  // The holder's own tooltip text, not a nested holder's.
  function tooltipText(holder) {
    return Array.prototype.find.call(holder.children, (child) => child.classList.contains('tooltiptext'));
  }

  function clamp(value, low, high) {
    return Math.max(low, Math.min(value, high));
  }

  function isVertical(side) {
    return side === 'above' || side === 'below';
  }

  // Top-left corner of a tooltip of this size on that side of the holder,
  // centred on it along the other axis.
  function corner(side, target, size) {
    const centerX = (target.left + target.right) / 2;
    const centerY = (target.top + target.bottom) / 2;
    const corners = {
      above: { left: centerX - size.width / 2, top: target.top - GAP_PX - size.height },
      below: { left: centerX - size.width / 2, top: target.bottom + GAP_PX },
      left: { left: target.left - GAP_PX - size.width, top: centerY - size.height / 2 },
      right: { left: target.right + GAP_PX, top: centerY - size.height / 2 },
    };

    return corners[side];
  }

  // How far the tooltip crosses the panel's edges on that side, in px:
  // along the side (cannot be slid away without covering the holder) and
  // across it (the tooltip longer than the panel).
  function crossing(side, place, size, panel) {
    const along = isVertical(side) ?
      [place.top, place.top + size.height, panel.height] : [place.left, place.left + size.width, panel.width];
    const across = isVertical(side) ? size.width - panel.width : size.height - panel.height;

    return Math.max(0, MARGIN_PX - along[0]) + Math.max(0, along[1] - (along[2] - MARGIN_PX)) +
      Math.max(0, across + 2 * MARGIN_PX);
  }

  // The first side, the holder's own then its fallbacks, where the tooltip
  // crosses no edge, else the one where it crosses least; then slid along
  // the edge to stay inside the panel, the arrow kept on the holder's middle.
  function placement(holder, size) {
    const target = holder.getBoundingClientRect();
    const panel = { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
    const own = holderSide(holder);
    const sides = [own].concat(FALLBACKS[own]);
    const scores = sides.map((side) => crossing(side, corner(side, target, size), size, panel));
    const best = scores.indexOf(0) >= 0 ? scores.indexOf(0) : scores.indexOf(Math.min(...scores));
    const side = sides[best];
    const place = corner(side, target, size);
    place.left = clamp(place.left, MARGIN_PX, panel.width - MARGIN_PX - size.width);
    place.top = clamp(place.top, MARGIN_PX, panel.height - MARGIN_PX - size.height);
    const middle = isVertical(side) ? (target.left + target.right) / 2 - place.left : (target.top + target.bottom) / 2 - place.top;
    const length = isVertical(side) ? size.width : size.height;
    place.arrow = clamp(middle, ARROW_HALF_PX + 1, length - ARROW_HALF_PX - 1) - ARROW_HALF_PX;
    place.side = side;

    return place;
  }

  function hide() {
    clearTimeout(showTimer);
    showTimer = null;
    layer.className = 'tooltipLayer';
    layer.innerHTML = '';
  }

  // Filled hidden first: UXP lays an element out a moment after it is
  // shown (measured sooner, it is an empty box at 0, 0), so the size is read
  // when the delay is over.
  function prepare(holder) {
    layer.innerHTML = tooltipText(holder).innerHTML;
    layer.className = 'tooltipLayer measuring';
    layer.style.left = '0px';
    layer.style.top = '0px';
  }

  function show(holder) {
    if (holder !== hovered || holder.classList.contains('hideTooltip')) {
      hide();
      return;
    }

    const box = layer.getBoundingClientRect();
    const place = placement(holder, { width: box.width, height: box.height });
    layer.insertAdjacentHTML('beforeend', ARROWS[place.side]);
    const arrow = layer.lastElementChild;
    arrow.style[isVertical(place.side) ? 'left' : 'top'] = place.arrow + 'px';
    layer.style.left = Math.round(place.left) + 'px';
    layer.style.top = Math.round(place.top) + 'px';
    layer.className = 'tooltipLayer shown';
  }

  function onOver(event) {
    const holder = event.target.closest && event.target.closest(HOLDERS);
    if (!holder || holder === hovered || !tooltipText(holder)) {
      return;
    }

    hide();
    hovered = holder;
    if (holder.classList.contains('hideTooltip')) {
      return;
    }
    prepare(holder);
    showTimer = setTimeout(() => show(holder), SHOW_DELAY_MS);
  }

  function onOut(event) {
    if (!hovered || hovered.contains(event.relatedTarget)) {
      return;
    }

    hovered = null;
    hide();
  }

  function init() {
    layer = document.createElement('div');
    layer.className = 'tooltipLayer';
    document.body.appendChild(layer);
    document.addEventListener('mouseover', onOver);
    document.addEventListener('mouseout', onOut);
    // Every way a holder hides its tooltip (scrub, dropdown, drag grab,
    // click) starts with a press.
    document.addEventListener('mousedown', hide, true);
  }

  return { init };
}());
