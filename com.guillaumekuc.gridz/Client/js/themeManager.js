// Panel colours and fonts follow Photoshop's theme, and change with it
// (Observer on CEP's theme event).
/* exported GridzPanel */
var GridzPanel = GridzPanel || {};

GridzPanel.theme = (function () {
  // Photoshop's four themes by the red of the panel background.
  const THEME_SHEETS = [
    { belowRed: 83, href: 'css/darkest.css' },
    { belowRed: 184, href: 'css/dark.css' },
    { belowRed: 240, href: 'css/light.css' },
    { belowRed: 256, href: 'css/lightest.css' },
  ];

  function toHexChannel(value, delta) {
    const shifted = isNaN(delta) ? value : value + delta;
    const clamped = Math.floor(Math.min(255, Math.max(0, shifted)));
    const hex = clamped.toString(16);

    return hex.length === 1 ? '0' + hex : hex;
  }

  function toHex(color, delta) {
    if (!color) {
      return '';
    }

    return toHexChannel(color.red, delta) + toHexChannel(color.green, delta) +
      toHexChannel(color.blue, delta);
  }

  function addCssRule(stylesheetId, selector, rule) {
    const stylesheetElement = document.getElementById(stylesheetId);
    if (!stylesheetElement) {
      return;
    }

    const stylesheet = stylesheetElement.sheet;
    if (stylesheet.addRule) {
      stylesheet.addRule(selector, rule);
      return;
    }
    if (stylesheet.insertRule) {
      stylesheet.insertRule(selector + ' { ' + rule + ' }', stylesheet.cssRules.length);
    }
  }

  function themeSheetFor(red) {
    const match = THEME_SHEETS.find((sheet) => red < sheet.belowRed);

    return match ? match.href : undefined;
  }

  function matchHostTheme(skinInfo) {
    const backgroundColor = skinInfo.panelBackgroundColor.color;
    const sheet = themeSheetFor(backgroundColor.red);
    addCssRule('hostStyle', '*', 'background-color:#' + toHex(backgroundColor));
    addCssRule('hostStyle', '*', 'font-size:' + skinInfo.baseFontSize + 'px;');
    addCssRule('hostStyle', '*', 'font-family:' + skinInfo.baseFontFamily);
    if (sheet) {
      document.getElementById('theme').href = sheet;
    }
  }

  function onHostThemeChange() {
    matchHostTheme(GridzPanel.host.getSkinInfo());
  }

  function init() {
    matchHostTheme(GridzPanel.host.getSkinInfo());
    GridzPanel.host.addEventListener(CSInterface.THEME_COLOR_CHANGED_EVENT, onHostThemeChange);
  }

  return { init };
}());
