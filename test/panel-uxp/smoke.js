// Smoke test of the UXP panel without Photoshop: the plugin folder served to
// headless Chrome, require('photoshop') answered by the golden test's UXP
// stub (requireShim.js), so the real panel, bridge and host run together.
// At the minimum panel width (207 px): loads without an error, no sideways
// overflow, the fields line up, Generate draws the grid, Persp. Match seeds
// the guides. Screenshots in test/panel-uxp/out. Not Photoshop's UXP
// renderer: layout quirks of UXP itself are left to the live check.
//   node test/panel-uxp/smoke.js
const fileSystem = require('fs');
const http = require('http');
const operatingSystem = require('os');
const path = require('path');
const { spawn } = require('child_process');
const assert = require('assert');

const rootFolder = path.join(__dirname, '..', '..');
const outFolder = path.join(__dirname, 'out');
const PANEL_PATH = '/com.guillaumekuc.gridz-uxp/index.html';
const HOST_SCRIPT_TAG = '<script src="js/host.js"></script>';
const SHIM_TAG = '<script src="/test/panel-uxp/requireShim.js"></script>';
const DEBUG_PORT = 9333;
const PANEL_SIZE = { width: 207, height: 520 };
const SETTLE_MS = 800;
const START_TIMEOUT_MS = 15000;
const CHROME_PATHS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];
const CONTENT_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff': 'font/woff' };

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

// The repo over HTTP; the panel page gets the require shim before host.js.
function serve() {
  const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.join(rootFolder, pathname);
    if (!file.startsWith(rootFolder) || !fileSystem.existsSync(file) || fileSystem.statSync(file).isDirectory()) {
      response.writeHead(404);
      response.end();
      return;
    }
    let body = fileSystem.readFileSync(file);
    if (pathname === PANEL_PATH) {
      body = body.toString('utf8').replace(HOST_SCRIPT_TAG, SHIM_TAG + HOST_SCRIPT_TAG);
    }
    response.writeHead(200, { 'Content-Type': CONTENT_TYPES[path.extname(file)] || 'application/octet-stream' });
    response.end(body);
  });

  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

function launchChrome() {
  const chromePath = CHROME_PATHS.find((candidate) => fileSystem.existsSync(candidate));
  assert.ok(chromePath, 'no Chrome or Edge found');
  const profile = fileSystem.mkdtempSync(path.join(operatingSystem.tmpdir(), 'gridz-smoke-'));

  return spawn(chromePath, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
}

// The page target, or undefined while Chrome is still starting.
async function findPage() {
  try {
    const targets = await (await fetch(`http://localhost:${DEBUG_PORT}/json`)).json();

    return targets.find((target) => target.type === 'page');
  } catch {
    return undefined;
  }
}

async function pageTarget() {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const page = await findPage();
    if (page) {
      return page;
    }
    await wait(200);
  }
  throw new Error('Chrome did not open its debugging port');
}

// One DevTools Protocol session; page errors and console errors collected.
function connect(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  const pending = new Map();
  const errors = [];
  let nextId = 1;
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
    }
    const handlers = pending.get(message.id);
    if (handlers) {
      pending.delete(message.id);
      handlers(message);
    }
  });
  function send(method, params = {}) {
    const id = nextId++;
    socket.send(JSON.stringify({ id, method, params }));

    return new Promise((resolve, reject) => pending.set(id, (message) =>
      (message.error ? reject(new Error(`${method}: ${message.error.message}`)) : resolve(message.result))));
  }

  return new Promise((resolve) => socket.addEventListener('open', () =>
    resolve({ send, errors, close: () => socket.close() })));
}

async function evaluate(session, expression) {
  const { result, exceptionDetails } = await session.send('Runtime.evaluate',
    { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) {
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  }

  return result.value;
}

async function screenshot(session, name) {
  const { data } = await session.send('Page.captureScreenshot', { format: 'png' });
  fileSystem.mkdirSync(outFolder, { recursive: true });
  fileSystem.writeFileSync(path.join(outFolder, `${name}.png`), Buffer.from(data, 'base64'));
}

const READ_PANEL = `(() => ({
  paths: smoke.stub.recorded.paths.map((recorded) => recorded.name),
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  // The visible elements past the right edge, to say what overflows.
  pastEdge: [...document.querySelectorAll('body *')].filter((item) => item.offsetParent !== null &&
    !item.closest('.tooltiptext') && item.getBoundingClientRect().right > document.documentElement.clientWidth)
    .map((item) => item.id || item.className).slice(0, 5),
  isGenerateShown: document.querySelector('#generate').offsetParent !== null,
  isPrintShown: document.querySelector('#print').offsetParent !== null,
  // The div shown for each number input (js/numInput.js)
  fieldsLeft: ['#cvx', '#fov', '#rx', '#density'].map((selector) =>
    Math.round(document.querySelector(selector).numField.getBoundingClientRect().left)),
}))()`;

// Rotation X's field: dragged 20 px right it reads 20°; clicked without a
// drag, its input shows for typing.
async function checkScrub(session) {
  const box = await evaluate(session, `(() => {
    const box = document.querySelector('#rx').numField.getBoundingClientRect();
    return { left: Math.round(box.left + box.width / 2), top: Math.round(box.top + box.height / 2) };
  })()`);
  const mouse = (type, left) => session.send('Input.dispatchMouseEvent',
    { type, x: left, y: box.top, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await mouse('mousePressed', box.left);
  await mouse('mouseMoved', box.left + 10);
  await mouse('mouseMoved', box.left + 20);
  await mouse('mouseReleased', box.left + 20);
  await wait(SETTLE_MS);
  const scrubbed = await evaluate(session, `[document.querySelector('#rx').value,
    document.querySelector('#rx').numField.textContent]`);
  assert.deepStrictEqual(scrubbed, ['20°', '20°'], 'dragging Rotation X scrubs it');
  await mouse('mousePressed', box.left);
  await mouse('mouseReleased', box.left);
  await wait(SETTLE_MS);
  const typing = await evaluate(session, `[document.querySelector('#rx').offsetParent !== null,
    document.activeElement === document.querySelector('#rx')]`);
  assert.deepStrictEqual(typing, [true, true], 'a click shows the input of Rotation X, focused');
  await evaluate(session, "document.querySelector('#rx').blur()");
}

// The Preview button's tooltip, over a two-line alert in the status line:
// shown by the one layer (js/tooltip.js) after its delay, inside the panel,
// on top at its middle, with its arrow; a press hides it.
const TOOLTIP_DELAY_MS = 1300;
async function checkTooltip(session) {
  const box = await evaluate(session, `(() => {
    document.querySelector('#matchStatus').innerHTML =
      '<span class="matchAlert">A problem long enough to take two lines</span>';
    const box = document.querySelector('#preview').getBoundingClientRect();
    return { left: Math.round(box.left + box.width / 2), top: Math.round(box.top + box.height / 2) };
  })()`);
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.left, y: box.top });
  await wait(TOOLTIP_DELAY_MS);
  const tip = await evaluate(session, `(() => {
    const layer = document.querySelector('.tooltipLayer');
    const box = layer.getBoundingClientRect();
    const top = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
    return { isShown: layer.classList.contains('shown'), isOnTop: layer.contains(top),
      isInside: box.left >= 0 && box.right <= document.documentElement.clientWidth && box.top >= 0,
      hasArrow: Boolean(layer.querySelector('.tipArrow')), text: layer.textContent.trim() };
  })()`);
  assert.deepStrictEqual([tip.isShown, tip.isOnTop, tip.isInside, tip.hasArrow], [true, true, true, true],
    `the Preview tooltip shows on top, inside the panel, with its arrow (${JSON.stringify(tip)})`);
  assert.ok(tip.text.startsWith('Shows the grid solved'), `the tooltip holds Preview's text (${tip.text})`);
  await screenshot(session, 'tooltip');
  await session.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.left, y: box.top, button: 'left', buttons: 1, clickCount: 1 });
  await session.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.left, y: box.top, button: 'left', buttons: 0, clickCount: 1 });
  const isHidden = await evaluate(session, "!document.querySelector('.tooltipLayer').classList.contains('shown')");
  assert.ok(isHidden, 'a press hides the tooltip');
}

async function hover(session, selector) {
  const point = await evaluate(session, `(() => {
    const box = document.querySelector('${selector}').getBoundingClientRect();
    return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2) };
  })()`);
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
}

// Flip (js/tooltip.js): tooltips at the panel's edges (the top lock, the
// right-hand reset) stay inside it and off their holder.
async function checkTooltipFlip(session) {
  for (const selector of ['#vpReset1', '#vpReset3', '#match']) {
    await hover(session, selector);
    await wait(TOOLTIP_DELAY_MS);
    const tip = await evaluate(session, `(() => {
      const box = document.querySelector('.tooltipLayer').getBoundingClientRect();
      const holder = document.querySelector('${selector}').getBoundingClientRect();
      const page = document.documentElement;
      return { isShown: document.querySelector('.tooltipLayer').classList.contains('shown'),
        isInside: box.left >= 0 && box.top >= 0 && box.right <= page.clientWidth && box.bottom <= page.clientHeight,
        coversHolder: box.left < holder.right && box.right > holder.left && box.top < holder.bottom && box.bottom > holder.top };
    })()`);
    assert.deepStrictEqual(tip, { isShown: true, isInside: true, coversHolder: false },
      `flip: the ${selector} tooltip stays inside the panel, off its holder`);
  }
}

// Types a value in a field as the user does: the input's blur reads it and fires.
async function typeValue(session, selector, value) {
  await evaluate(session, `(() => {
    const field = document.querySelector('${selector}');
    field.value = '${value}';
    field.dispatchEvent(new Event('blur'));
  })()`);
  await wait(SETTLE_MS);
}

const READ_CURVATURE = `(() => {
  const grid = require('photoshop').app.activeDocument.pathItems.find((item) => item.name === 'Gridz');
  return {
    fovMax: String(document.querySelector('#fov').max),
    fov: document.querySelector('#fov').value,
    isMatchOff: !document.querySelector('#curvedNotice').classList.contains('hidden'),
    lensPoints: grid.subPathItems[4].pathPoints.length,
  };
})()`;

// The curvature lock: the field disabled, a double-click on its label
// keeps the value; pressed again, the field back.
async function checkCurvatureLock(session) {
  const PRESS_LOCK = `(() => {
    const lock = document.querySelector('#curvatureLock');
    lock.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  })()`;
  await evaluate(session, PRESS_LOCK);
  await evaluate(session, "document.querySelector('.resets[data-resets=\"curvature\"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))");
  await wait(SETTLE_MS);
  const locked = await evaluate(session, `(() => ({
    isDisabled: document.querySelector('#curvature').disabled,
    value: document.querySelector('#curvature').value,
  }))()`);
  assert.deepStrictEqual(locked, { isDisabled: true, value: '60 %' }, 'curvature lock: field disabled, reset skipped');
  await evaluate(session, PRESS_LOCK);
  assert.strictEqual(await evaluate(session, "document.querySelector('#curvature').disabled"), false,
    'curvature lock: pressed again, the field back');
}

const READ_CURVED_MATCH = `(() => ({
  isTabShown: !document.querySelector('#perspMatch').classList.contains('hidden'),
  isNoticeShown: document.querySelector('#curvedNotice').offsetParent !== null,
  isCountShown: document.querySelector('#vpCount').offsetParent !== null,
  hasGuides: smoke.stub.recorded.paths.some((recorded) => recorded.name.startsWith('guides')),
}))()`;

async function checkCurvedMatch(session) {
  await evaluate(session, "document.querySelector('#perspMatchBtn').click()");
  await wait(SETTLE_MS);
  assert.deepStrictEqual(await evaluate(session, READ_CURVED_MATCH),
    { isTabShown: true, isNoticeShown: true, isCountShown: false, hasGuides: false },
    'curved grid: Persp. Match opens on its notice, no guides');
  await screenshot(session, 'persp-match-curved');
  await evaluate(session, "document.querySelector('#settingsBtn').click()");
  await wait(SETTLE_MS);
}

// Curvature 60 % (k 0.4): the grid is redrawn curved (a lens sub path of
// one point), the field of vision may pass 180°, Persp. Match is off: its
// tab opens on a notice, no guides. Back to 0 %: the field of vision comes
// back under 180°, Persp. Match on.
async function checkCurvature(session) {
  await typeValue(session, '#curvature', '60');
  await typeValue(session, '#fov', '220');
  const curved = await evaluate(session, READ_CURVATURE);
  assert.deepStrictEqual(curved, { fovMax: '359', fov: '220°', isMatchOff: true, lensPoints: 1 },
    'curvature 60 %: curved grid, FoV past 180°, Persp. Match off');
  await screenshot(session, 'settings-curved');
  await checkCurvedMatch(session);
  await checkCurvatureLock(session);
  await typeValue(session, '#curvature', '0');
  const straight = await evaluate(session, READ_CURVATURE);
  assert.deepStrictEqual([straight.fovMax, straight.fov, straight.isMatchOff], ['180', '180°', false],
    'curvature 0 %: FoV back within 180°, Persp. Match on');
  assert.ok(straight.lensPoints > 1, 'curvature 0 %: a straight grid again, no lens');
  await typeValue(session, '#fov', '90');
}

async function checkPanel(session) {
  await session.send('Runtime.enable');
  await session.send('Page.enable');
  await session.send('Emulation.setDeviceMetricsOverride',
    { ...PANEL_SIZE, deviceScaleFactor: 2, mobile: false });
  await session.send('Emulation.setEmulatedMedia',
    { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const server = await serve();
  await session.send('Page.navigate', { url: `http://localhost:${server.address().port}${PANEL_PATH}` });
  await wait(SETTLE_MS * 2);
  let panel = await evaluate(session, READ_PANEL);
  const fieldsLeft = panel.fieldsLeft[0];
  assert.deepStrictEqual(session.errors, [], 'the panel loads without an error');
  assert.ok(panel.overflow <= 0, `no sideways overflow at ${PANEL_SIZE.width} px (${panel.overflow} px: ${panel.pastEdge})`);
  assert.strictEqual(new Set(panel.fieldsLeft).size, 1, `fields line up across groups (${panel.fieldsLeft})`);
  assert.ok(panel.isGenerateShown, 'Generate shows before a grid');
  await screenshot(session, 'settings-no-grid');

  await evaluate(session, "document.querySelector('#generate').click()");
  await wait(SETTLE_MS);
  panel = await evaluate(session, READ_PANEL);
  assert.ok(panel.paths.includes('Gridz'), 'Generate draws the grid');
  assert.ok(!panel.isGenerateShown && panel.isPrintShown, 'the grid buttons show');
  await screenshot(session, 'settings-grid');
  await checkScrub(session);
  await checkCurvature(session);

  await evaluate(session, "document.querySelector('#perspMatchBtn').click()");
  await wait(SETTLE_MS);
  panel = await evaluate(session, READ_PANEL);
  assert.ok(panel.paths.includes('guides 3VP [Gridz]'), 'Persp. Match seeds the guides');
  assert.ok(panel.overflow <= 0, `Persp. Match: no sideways overflow (${panel.pastEdge})`);
  await screenshot(session, 'persp-match');
  await checkTooltip(session);
  await checkTooltipFlip(session);
  server.close();
  assert.deepStrictEqual(session.errors, [], 'no error while used');

  return { ...panel, fieldsLeft };
}

async function main() {
  const chrome = launchChrome();
  try {
    const session = await connect((await pageTarget()).webSocketDebuggerUrl);
    const panel = await checkPanel(session);
    session.close();
    console.log(`panel-uxp: loads, Generate, Persp. Match at ${PANEL_SIZE.width} px, fields aligned at x=${panel.fieldsLeft}, scrub and type, curvature, tooltip layer, flip at the edges; screenshots in test/panel-uxp/out`);
  } finally {
    chrome.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
