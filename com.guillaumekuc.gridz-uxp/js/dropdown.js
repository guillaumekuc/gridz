// Dropdowns (select.dropdown): UXP draws <select> as a native widget, above
// every tooltip whatever the z-index (the Persp. Match tooltips went behind
// them). So each select is shown as a div (.dropField, right after it) that
// opens a menu of divs (.dropMenu). The select stays the model: its value,
// its options' disabled flag and its 'change' event; writing select.value
// updates the div.
/* exported GridzPanel */
var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});

GridzPanel.dropdown = (function () {
  const CHEVRON = '<svg class="dropChevron" viewBox="0 0 8 5"><path d="M0 0 L8 0 L4 5 Z"/></svg>';
  let openSelect = null;

  function options(select) {
    return Array.prototype.slice.call(select.querySelectorAll('option'));
  }

  function selectedText(select) {
    const option = options(select).find((item) => item.value === select.value);

    return option ? option.textContent : '';
  }

  function showValue(select) {
    select.dropField.querySelector('.dropText').textContent = selectedText(select);
  }

  function close() {
    if (!openSelect) {
      return;
    }

    openSelect.dropMenu.classList.remove('open');
    openSelect.parentNode.classList.remove('hideTooltip');
    openSelect = null;
  }

  function choose(select, option) {
    close();
    if (option.disabled || option.value === select.value) {
      return;
    }

    select.value = option.value;
    select.dispatchEvent(new Event('change'));
  }

  // The options as they are now (the model disables some), the chosen one
  // marked.
  function fillMenu(select) {
    const menu = select.dropMenu;
    menu.innerHTML = '';
    options(select).forEach((option) => {
      const item = document.createElement('div');
      item.className = 'dropOption' + (option.disabled ? ' disabled' : '') +
        (option.value === select.value ? ' selected' : '');
      item.textContent = option.textContent;
      item.addEventListener('mousedown', (event) => {
        event.stopPropagation();
        choose(select, option);
      });
      menu.appendChild(item);
    });
  }

  function toggle(select) {
    if (openSelect === select) {
      close();
      return;
    }

    close();
    fillMenu(select);
    select.dropMenu.classList.add('open');
    select.parentNode.classList.add('hideTooltip');
    openSelect = select;
  }

  // select.value written by the model shows in the div too.
  function mirrorValue(select) {
    let prototype = Object.getPrototypeOf(select);
    let native = null;
    while (prototype && !native) {
      native = Object.getOwnPropertyDescriptor(prototype, 'value');
      prototype = Object.getPrototypeOf(prototype);
    }
    Object.defineProperty(select, 'value', {
      configurable: true,
      get() {
        return native.get.call(this);
      },
      set(value) {
        native.set.call(this, value);
        showValue(this);
      },
    });
  }

  function addField(select) {
    const field = document.createElement('div');
    field.className = 'dropField';
    field.innerHTML = '<span class="dropText"></span>' + CHEVRON;
    const menu = document.createElement('div');
    menu.className = 'dropMenu';
    select.parentNode.insertBefore(menu, select.nextSibling);
    select.parentNode.insertBefore(field, select.nextSibling);
    select.dropField = field;
    select.dropMenu = menu;
    field.addEventListener('mousedown', (event) => {
      event.stopPropagation();
      toggle(select);
    });
    mirrorValue(select);
    showValue(select);
  }

  function init() {
    document.querySelectorAll('select.dropdown').forEach(addField);
    document.addEventListener('mousedown', close);
  }

  return { init };
}());
