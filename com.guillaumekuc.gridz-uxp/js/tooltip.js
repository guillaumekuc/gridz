// Tooltips, all in one place. Each holder (.tooltip and the classes below)
// keeps its text in a hidden .tooltiptext; this file shows it, in one of
// three modes to compare in Photoshop (the button at the right of the top
// bar, labelled with the mode, switches them; the choice is kept):
// - flip: one layer, the last element of <body>, drawn on top of every HTML
//   element (drawn inside their holders, tooltips went behind later ones
//   whatever the z-index). Placed on the holder's side (above: .tooltip,
//   .tltooltip, .trtooltip; left: .ltooltip; right: .rtooltip, .brtooltip),
//   else the opposite side, else the two others: the first where it does
//   not cross the panel's edges; slid along the edge, its arrow on the
//   holder's middle.
// - title: the text copied to the holder's `title` attribute, drawn by the
//   host outside the panel, if it draws them.
// - footer: a status line under the panel shows the hovered holder's text.
// A holder with .hideTooltip shows none (scrub, open dropdown, drag grab,
// a click on a button: set by their own scripts).
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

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
  const MODES = ['flip', 'title', 'footer'];
  const LINE_BREAK = /<br\s*\/?>/gi;
  const TAG = /<[^>]*>/g;
  const SPACES = /\s+/g;
  const MODE_KEY = 'gridzTooltipMode';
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
  let mode = 'flip';
  let layer = null;
  let footer = null;
  let modeButton = null;
  let modeLabel = null;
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

  // The text as plain lines, for `title`.
  function plainText(holder) {
    return tooltipText(holder).innerHTML
      .replace(LINE_BREAK, '\n')
      .replace(TAG, '')
      .split('\n')
      .map((line) => line.replace(SPACES, ' ').trim())
      .filter(Boolean)
      .join('\n');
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
    footer.innerHTML = '';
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
    if (mode === 'title' || !holder || holder === hovered || !tooltipText(holder)) {
      return;
    }

    hide();
    hovered = holder;
    if (holder.classList.contains('hideTooltip')) {
      return;
    }
    if (mode === 'footer') {
      footer.innerHTML = tooltipText(holder).innerHTML;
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

  // Holders added later (the vanishing point rows) get theirs on the next
  // switch to title; the rows are filled before init.
  function setTitles(isOn) {
    document.querySelectorAll(HOLDERS).forEach((holder) => {
      if (!tooltipText(holder)) {
        return;
      }

      if (isOn) {
        holder.setAttribute('title', plainText(holder));
      } else {
        holder.removeAttribute('title');
      }
    });
  }

  function setMode(name) {
    mode = MODES.indexOf(name) >= 0 ? name : 'flip';
    hovered = null;
    hide();
    setTitles(mode === 'title');
    document.body.classList.toggle('footerTips', mode === 'footer');
    modeLabel.textContent = mode;
    try {
      window.localStorage.setItem(MODE_KEY, mode);
    } catch (error) {
      // Not kept: the panel still works.
    }
  }

  function storedMode() {
    try {
      return window.localStorage.getItem(MODE_KEY);
    } catch (error) {
      return null;
    }
  }

  function init() {
    layer = document.createElement('div');
    layer.className = 'tooltipLayer';
    document.body.appendChild(layer);
    footer = document.querySelector('#tipFooter');
    modeButton = document.querySelector('#tipModeBtn');
    modeLabel = document.querySelector('#tipModeLabel');
    modeButton.addEventListener('click', () => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]));
    document.addEventListener('mouseover', onOver);
    document.addEventListener('mouseout', onOut);
    // Every way a holder hides its tooltip (scrub, dropdown, drag grab,
    // click) starts with a press; the footer keeps its text.
    document.addEventListener('mousedown', () => {
      if (mode === 'flip') {
        hide();
      }
    }, true);
    setMode(storedMode());
  }

  return { init, setMode };
}());
