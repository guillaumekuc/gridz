// UXP draws <button> as its own widget and ignores most of the panel's CSS
// (the CEP look came out as white pills), and loads no icon font. So the
// panel's buttons are <div class="btn">: this gives them the `disabled`
// property the panel code sets and reads (mirrored in the attribute, which
// the CSS greys out and clicks skip), and puts the icons in as inline SVG
// (js/icons.js), one per state, the CSS showing the current one.
var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});

GridzPanel.buttons = (function () {
  // Icon holders: their icons, the first shown unless a state class says otherwise.
  const ICONS_BY_CLASS = {
    lock: ['LockOpen', 'LockClosed'],
    fovAxis: ['arrows_h', 'arrows_v', 'arrows_k'],
    visibility: ['visible', 'invisible'],
    print: ['printer'],
    delete: ['delete'],
    'ico-grab': ['grab'],
  };

  function iconMarkup(name) {
    const icon = GridzPanel.icons[name];

    return `<svg class="icon icon-${name}" viewBox="${icon.viewBox}">${icon.shapes}</svg>`;
  }

  function addIcons() {
    Object.entries(ICONS_BY_CLASS).forEach(([className, names]) => {
      document.querySelectorAll(`.${className}`).forEach((holder) => {
        holder.insertAdjacentHTML('afterbegin', names.map(iconMarkup).join(''));
      });
    });
  }

  function defineDisabled(button) {
    Object.defineProperty(button, 'disabled', {
      get: () => button.hasAttribute('disabled'),
      set: (isDisabled) => {
        if (isDisabled) {
          button.setAttribute('disabled', '');
        } else {
          button.removeAttribute('disabled');
        }
      },
    });
  }

  // A disabled button takes no click, like a native one.
  function blockDisabledClicks() {
    ['mousedown', 'click'].forEach((type) => {
      document.addEventListener(type, (event) => {
        const target = /** @type {Element} */ (event.target);
        const button = /** @type {PanelControl | null} */ (target.closest && target.closest('.btn'));
        if (button && button.disabled) {
          event.stopPropagation();
          event.preventDefault();
        }
      }, true);
    });
  }

  function init() {
    document.querySelectorAll('.btn').forEach(defineDisabled);
    blockDisabledClicks();
    addIcons();
  }

  init();

  return { init };
})();
