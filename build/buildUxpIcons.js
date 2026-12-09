// UXP loads no @font-face, so the CEP icon font cannot draw the panel's
// icons: the SVGs in com.guillaumekuc.gridz-uxp/icons/svg are joined into
// js/icons.js as inline shapes (paths and circles), filled by the theme's
// text color. The same icons go to the Krita docker as
// gridz-krita/gridz/icons.json (gridz/icons.py draws them). Committed so the
// plugin folders load as is. --check: fail when they differ from the SVGs.
const fileSystem = require('fs');
const path = require('path');

const WINDOWS_LINE_ENDING = /\r\n/g;
const pluginFolder = path.join(__dirname, '..', 'com.guillaumekuc.gridz-uxp');
const svgFolder = path.join(pluginFolder, 'icons', 'svg');
const builtFile = path.join(pluginFolder, 'js', 'icons.js');
const kritaFile = path.join(__dirname, '..', 'gridz-krita', 'gridz', 'icons.json');
const ICONS = ['LockOpen', 'LockClosed', 'arrows_h', 'arrows_v', 'arrows_k', 'visible', 'invisible',
  'printer', 'delete', 'grab'];
const SHAPE = /<(path|circle)\b[^>]*>/g;
const KEPT_ATTRIBUTES = /\b(d|cx|cy|r)="([^"]*)"/g;
const WHITESPACE = /\s+/g;
const VIEW_BOX = /viewBox="([^"]*)"/;
const TAG_NAME = /<(\w+)/;
const HEADER =
  '// Built from icons/svg by `npm run build`. Edit the SVGs, not this file.\n' +
  '/* eslint-disable */\n' +
  'var GridzPanel = GridzPanel || /** @type {typeof GridzPanel} */ ({});\n' +
  'GridzPanel.icons = ';
const FOOTER = ';\n';

function readText(file) {
  return fileSystem.readFileSync(file, 'utf8').replace(WINDOWS_LINE_ENDING, '\n');
}

// One icon as its viewBox and its shapes, attributes other than geometry
// dropped (fills, styles and invisible canvas rects come from the CSS).
function readIcon(name) {
  const svg = readText(path.join(svgFolder, `${name}.svg`));
  const viewBox = VIEW_BOX.exec(svg)[1];
  const shapes = (svg.match(SHAPE) || []).map((tag) => {
    const kind = TAG_NAME.exec(tag)[1];
    const attributes = [...tag.matchAll(KEPT_ATTRIBUTES)]
      .map(([, key, value]) => `${key}="${value.replace(WHITESPACE, ' ').trim()}"`);

    return `<${kind} ${attributes.join(' ')}/>`;
  });

  return { viewBox, shapes: shapes.join('') };
}

function readIcons() {
  return Object.fromEntries(ICONS.map((name) => [name, readIcon(name)]));
}

// Written, or with --check compared; false when stale.
function writeOrCheck(file, built, label) {
  const current = fileSystem.existsSync(file) ? readText(file) : '';
  if (!process.argv.includes('--check')) {
    fileSystem.writeFileSync(file, built);
    console.log(`build: ${label} written`);
    return true;
  }
  if (current !== built) {
    console.error(`build: ${label} is stale: run npm run build`);
    return false;
  }

  console.log(`build: ${label} is current`);

  return true;
}

function main() {
  const icons = readIcons();
  const results = [
    writeOrCheck(builtFile, HEADER + JSON.stringify(icons, null, 2) + FOOTER, 'gridz-uxp/js/icons.js'),
    writeOrCheck(kritaFile, JSON.stringify(icons, null, 2) + '\n', 'gridz-krita/gridz/icons.json'),
  ];
  if (results.includes(false)) {
    process.exit(1);
  }
}

main();
