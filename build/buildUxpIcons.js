// UXP loads no @font-face, so the CEP icon font cannot draw the panel's
// icons: the SVGs in com.guillaumekuc.gridz-uxp/icons/svg are joined into
// js/icons.js as inline shapes (paths and circles), filled by the theme's
// text color. Committed so the plugin folder loads as is. --check: fail
// when it differs from the SVGs.
const fileSystem = require('fs');
const path = require('path');

const WINDOWS_LINE_ENDING = /\r\n/g;
const pluginFolder = path.join(__dirname, '..', 'com.guillaumekuc.gridz-uxp');
const svgFolder = path.join(pluginFolder, 'icons', 'svg');
const builtFile = path.join(pluginFolder, 'js', 'icons.js');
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

function buildIcons() {
  const icons = Object.fromEntries(ICONS.map((name) => [name, readIcon(name)]));

  return HEADER + JSON.stringify(icons, null, 2) + FOOTER;
}

function main() {
  const built = buildIcons();
  const current = fileSystem.existsSync(builtFile) ? readText(builtFile) : '';
  if (!process.argv.includes('--check')) {
    fileSystem.writeFileSync(builtFile, built);
    console.log('build: gridz-uxp/js/icons.js written');
    return;
  }
  if (current !== built) {
    console.error('build: gridz-uxp/js/icons.js is stale: run npm run build');
    process.exit(1);
  }

  console.log('build: gridz-uxp/js/icons.js is current');
}

main();
