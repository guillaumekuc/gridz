// The Gridz panel in a live Photoshop, driven over CEP remote debugging: a new
// document, then the panel used as a person would (typed values, Generate,
// FoV axis, Grab, Delete), each step's fields, buttons and paths checked and
// the panel screenshotted to test/panel/out.
// Needs: PlayerDebugMode 1 (HKCU\Software\Adobe\CSXS.11), the dev-only
// com.guillaumekuc.gridz/.debug file (port 8088, git-ignored, never released),
// Photoshop running with the Gridz panel open (Window > Extensions > Gridz).
//   node test/panel/run.js
const fileSystem = require('fs');
const path = require('path');

const DEBUG_PORT = 8088;
const PANEL_PAGE = 'index.html';
const SETTLE_MS = 1500;
const RELOAD_MS = 4000;
const BACKSLASHES = /\\/g;
const HOST_SCRIPT = path.join(__dirname, '..', '..', 'com.guillaumekuc.gridz', 'Host', 'hostScript.jsx')
  .replace(BACKSLASHES, '/');
const REQUEST_TIMEOUT_MS = 60000;
const CANVAS = { width: 1920, height: 1080 };
const FIELDS = ['cvx', 'cvy', 'fov', 'fLength', 'rx', 'ry', 'rz'];
const BUTTONS = ['generate', 'grabBtn', 'dragGrabBtn', 'print', 'visibility', 'delete', 'fovAxis', 'perspMatchBtn'];
const GRID_BUTTONS = ['dragGrabBtn', 'print', 'visibility', 'delete'];
const outFolder = path.join(__dirname, 'out');

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function panelTarget() {
  let targets;
  try {
    targets = await (await fetch(`http://localhost:${DEBUG_PORT}/json`)).json();
  } catch {
    throw new Error(`no panel on port ${DEBUG_PORT}: open Photoshop and Window > Extensions > Gridz`);
  }
  const target = targets.find((candidate) => candidate.url.includes(PANEL_PAGE));
  if (!target) {
    throw new Error(`port ${DEBUG_PORT} answers but lists no ${PANEL_PAGE}`);
  }

  return target;
}

// One DevTools Protocol session on the panel page.
function connect(webSocketUrl) {
  const socket = new WebSocket(webSocketUrl);
  const pending = new Map();
  let nextId = 1;
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    const handlers = pending.get(message.id);
    if (!handlers) {
      return;
    }
    pending.delete(message.id);
    if (message.error) {
      handlers.reject(new Error(message.error.message));
      return;
    }
    handlers.resolve(message.result);
  });

  // Node's WebSocket does not keep the process alive: the timer does, and the
  // panel can take seconds to answer while Photoshop is in the background.
  function send(method, params = {}) {
    const id = nextId++;
    socket.send(JSON.stringify({ id, method, params }));

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method}: no answer in ${REQUEST_TIMEOUT_MS / 1000} s`));
      }, REQUEST_TIMEOUT_MS);
      pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
    });
  }

  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve({ send, close: () => socket.close() }));
    socket.addEventListener('error', () => reject(new Error(`cannot connect to ${webSocketUrl}`)));
  });
}

async function evaluate(session, expression) {
  const { result, exceptionDetails } = await session.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) {
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  }

  return result.value;
}

// ExtendScript run from the panel, as the panel itself does.
function host(session, script) {
  return evaluate(session, `new Promise((resolve) => new CSInterface().evalScript(${JSON.stringify(script)}, resolve))`);
}

async function screenshot(session, name) {
  const { data } = await session.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(outFolder, `${name}.png`);
  fileSystem.writeFileSync(file, Buffer.from(data, 'base64'));

  return path.relative(process.cwd(), file);
}

// What a person sees in the panel: field values, which buttons show, which
// are pressed or disabled, which inputs are disabled.
function readPanel(session) {
  return evaluate(session, `(() => {
    const fields = {};
    const inputsDisabled = [];
    ${JSON.stringify(FIELDS)}.forEach((id) => {
      const input = document.getElementById(id);
      fields[id] = input.value;
      if (input.disabled) { inputsDisabled.push(id); }
    });
    const buttons = {};
    ${JSON.stringify(BUTTONS)}.forEach((id) => {
      const button = document.getElementById(id);
      const isHidden = button.closest('.hidden') !== null;
      buttons[id] = (isHidden ? 'hidden' : 'shown') +
        (button.classList.contains('active') ? ' active' : '') +
        (button.disabled ? ' disabled' : '');
    });
    const locksActive = Array.from(document.querySelectorAll('.lock'))
      .filter((lock) => lock.classList.contains('active')).map((lock) => lock.id);

    return { fields, buttons, inputsDisabled, locksActive,
      grabMode: GridzPanel.state.isInGrabMode, canvas: GridzPanel.state.canvas,
      dialogs: window.gridzTestDialogs.splice(0) };
  })()`);
}

// The document's paths: names, and the grid's sub path count and handles.
async function readPaths(session) {
  const answer = await host(session, `(function () {
    var paths = app.activeDocument.pathItems;
    var names = [];
    var grid = '';
    var handles = [];
    var index;
    var subPaths;
    var anchor;
    for (index = 0; index < paths.length; index++) { names.push(paths[index].name); }
    try {
      subPaths = paths.getByName('Gridz').subPathItems;
      for (index = 0; index < 4 && index < subPaths.length; index++) {
        anchor = subPaths[index].pathPoints[0].anchor;
        handles.push(Math.round(anchor[0]) + ',' + Math.round(anchor[1]));
      }
      grid = subPaths.length + ':' + handles.join(';');
    } catch (missing) {}
    return names.join('|') + '#' + grid;
  }())`);
  const [names, grid] = String(answer).split('#');
  const [subPaths, handles] = grid ? grid.split(':') : ['0', ''];

  return { names: names ? names.split('|') : [], gridSubPaths: Number(subPaths), gridHandles: handles };
}

function gridPathCount(paths) {
  return paths.names.filter((name) => name.startsWith('Gridz')).length;
}

// Typing in a field: focus, the text, then Enter (the panel blurs on Enter).
function type(session, id, text) {
  return evaluate(session, `(() => {
    const input = document.getElementById(${JSON.stringify(id)});
    input.focus();
    input.value = ${JSON.stringify(text)};
    input.blur();
  })()`);
}

function click(session, id) {
  return evaluate(session, `document.getElementById(${JSON.stringify(id)}).click()`);
}

// A new document, typed values, Generate, the FoV axis, then Grab and Delete.
async function scenario(session, step) {
  await host(session, `app.documents.add(new UnitValue(${CANVAS.width}, 'px'), new UnitValue(${CANVAS.height}, 'px'), 72, 'Gridz panel test')`);
  await step('new-document', (seen) => [
    ['center of vision starts centered (x)', seen.fields.cvx === '0 %', seen.fields.cvx],
    ['center of vision starts centered (y)', seen.fields.cvy === '0 %', seen.fields.cvy],
    ['Generate shown, grid buttons hidden', seen.buttons.generate.startsWith('shown') && seen.buttons.dragGrabBtn.startsWith('hidden'), seen.buttons],
  ]);

  await type(session, 'cvx', '-50%');
  await type(session, 'cvy', `${CANVAS.height / 4} px`);
  await step('typed-percent', (seen) => [
    ['-50% reads as halfway to the left border', seen.fields.cvx === '-50 %', seen.fields.cvx],
    ['px a quarter down reads as +50 % (up is +)', seen.fields.cvy === '50 %', seen.fields.cvy],
    ['typing before Generate draws no grid', gridPathCount(seen.paths) === 0, seen.paths.names],
  ]);

  await type(session, 'cvx', '0');
  await type(session, 'cvy', '0');
  await click(session, 'generate');
  const generated = await step('generate', (seen) => [
    ['one Gridz path with rays', seen.paths.gridSubPaths > 4 && gridPathCount(seen.paths) === 1, seen.paths],
    ['Generate gives way to Drag grab, Print, Visibility, Delete', seen.buttons.generate.startsWith('hidden') &&
      GRID_BUTTONS.every((id) => seen.buttons[id].startsWith('shown')), seen.buttons],
  ]);

  // The button is hidden; a stale call (or a shortcut) must not add a second path.
  await evaluate(session, 'GridzPanel.model.generate()');
  await step('generate-again', (seen) => [
    ['still one Gridz path', gridPathCount(seen.paths) === 1, seen.paths.names],
  ]);

  // Across, up, diagonal, back across: one grid, one focal length (35 mm equivalent).
  for (const axis of ['v', 'k', 'h']) {
    await click(session, 'fovAxis');
    await step('fov-axis-' + axis, (seen) => [
      ['the grid stays as it is', seen.paths.gridHandles === generated.paths.gridHandles, seen.paths.gridHandles],
      ['FoV shows the value for the new axis', axis === 'h' ?
        seen.fields.fov === generated.fields.fov : seen.fields.fov !== generated.fields.fov, seen.fields],
      ['focal length unchanged', seen.fields.fLength === generated.fields.fLength, seen.fields],
    ]);
  }

  await grabAndDelete(session, step);
}

// Grab pressed and released (no move, then the center of vision moved),
// then Delete.
async function grabAndDelete(session, step) {
  await click(session, 'grabBtn');
  await step('grab-on', (seen) => [
    ['Grab pressed, inputs locked', seen.buttons.grabBtn.includes('active') && seen.inputsDisabled.length === FIELDS.length, seen],
    ['grab path drawn', seen.paths.names.includes('grab [Gridz]'), seen.paths.names],
  ]);

  await click(session, 'grabBtn');
  await step('grab-off', (seen) => [
    ['Grab released', !seen.buttons.grabBtn.includes('active') && seen.grabMode === false, seen.buttons.grabBtn],
    ['inputs unlocked again', seen.inputsDisabled.length === 0 && seen.locksActive.length === 0, seen],
    ['buttons enabled again', Object.values(seen.buttons).every((shown) => !shown.includes('disabled')), seen.buttons],
    ['grab path gone', !seen.paths.names.includes('grab [Gridz]'), seen.paths.names],
  ]);

  // A handle moved as the pen would: the center of vision, 100 px right and
  // 50 px down, then Grab released.
  await click(session, 'grabBtn');
  const beforeMove = await step('grab-move-on', (seen) => [
    ['Grab pressed again', seen.buttons.grabBtn.includes('active'), seen.buttons.grabBtn],
  ]);
  await host(session, `(function () {
    var photoshop = Gridz.photoshop;
    photoshop.withPixelUnits(function () {
      var handles = photoshop.readHandles(photoshop.PATH_NAMES.grab);
      handles.centerOfVision = { x: handles.centerOfVision.x + 100, y: handles.centerOfVision.y + 50 };
      photoshop.removePath(photoshop.PATH_NAMES.grab);
      photoshop.drawPath(photoshop.PATH_NAMES.grab, photoshop.handleLists(handles));
    });
  }())`);
  await click(session, 'grabBtn');
  await step('grab-move-off', (seen) => [
    ['the grid follows the moved center of vision', seen.paths.gridHandles.split(';')[0] ===
      beforeMove.paths.gridHandles.split(';')[0].split(',').map((value, axis) => Number(value) + [100, 50][axis]).join(','), seen.paths.gridHandles],
    ['the fields show the new center of vision', seen.fields.cvx === `${Math.round(100 / (CANVAS.width / 2) * 100)} %` &&
      seen.fields.cvy === `${Math.round(-50 / (CANVAS.height / 2) * 100)} %`, seen.fields],
    ['Grab released, inputs unlocked', !seen.buttons.grabBtn.includes('active') && seen.inputsDisabled.length === 0, seen],
  ]);

  await resetsAndMatch(session, step);

  await click(session, 'delete');
  await step('delete', (seen) => [
    ['grid deleted', gridPathCount(seen.paths) === 0, seen.paths.names],
    ['Generate back', seen.buttons.generate.startsWith('shown') && seen.buttons.dragGrabBtn.startsWith('hidden'), seen.buttons],
    ['center of vision centered again', seen.fields.cvx === '0 %' && seen.fields.cvy === '0 %', seen.fields],
  ]);
}

function doubleClick(session, selector) {
  return evaluate(session, `document.querySelector(${JSON.stringify(selector)})
    .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
}

function readExtras(session) {
  return evaluate(session, `(() => ({
    grabLabel: document.getElementById('grabLabel').textContent,
    vpStates: [1, 2, 3].map((number) => document.getElementById('vpState' + number).textContent),
    vpShown: [1, 2, 3].filter((number) => !document.getElementById('vpName' + number).classList.contains('hidden')),
    matchDisabled: document.getElementById('match').disabled,
    previewDisabled: document.getElementById('preview').disabled,
    previewLabel: document.getElementById('previewLabel').textContent,
  }))()`);
}

// Double-click resets (a locked field kept), Grab's label, and Persp.
// Match: guides on opening, the count, Preview, Cancel.
async function resetsAndMatch(session, step) {
  await type(session, 'rx', '20');
  await type(session, 'ry', '30');
  await type(session, 'fov', '60');
  await evaluate(session, `document.getElementById('ryLock').dispatchEvent(new MouseEvent('mousedown'));
    document.dispatchEvent(new MouseEvent('mouseup'))`);
  await doubleClick(session, '[data-resets="rx ry rz"]');
  await doubleClick(session, '[data-resets="fov"]');
  await step('double-click-resets', (seen) => [
    ['Rotation label resets rx', seen.fields.rx === '0°', seen.fields],
    ['locked ry kept', seen.fields.ry === '30°', seen.fields],
    ['Field of Vision label resets to 90°', seen.fields.fov === '90°', seen.fields],
  ]);
  await evaluate(session, `document.getElementById('ryLock').dispatchEvent(new MouseEvent('mousedown'));
    document.dispatchEvent(new MouseEvent('mouseup'))`);
  await doubleClick(session, '[data-resets="ry"]');
  await step('double-click-unlocked', (seen) => [
    ['unlocked, Y label resets ry', seen.fields.ry === '0°', seen.fields],
  ]);

  await click(session, 'grabBtn');
  const grabbing = await readExtras(session);
  await click(session, 'grabBtn');
  const released = await readExtras(session);
  await step('grab-label', () => [
    ['Grab reads Done while grabbing', grabbing.grabLabel === 'Done', grabbing],
    ['and Grab again once released', released.grabLabel === 'Grab', released],
  ]);

  await click(session, 'perspMatchBtn');
  await wait(2 * SETTLE_MS);
  const opened = await readExtras(session);
  const openedPaths = await readPaths(session);
  await evaluate(session, `(() => { const menu = document.querySelector('#vpCount'); menu.value = '2'; menu.dispatchEvent(new Event('change')); })()`);
  await wait(2 * SETTLE_MS);
  const two = await readExtras(session);
  await click(session, 'preview');
  const previewing = await readExtras(session);
  await click(session, 'cancelMatch');
  await wait(SETTLE_MS);
  const cancelled = { paths: await readPaths(session), panel: await readPanel(session) };
  await step('persp-match', () => [
    ['opening the tab shows the guides, 3 rows, each valid', openedPaths.names.includes('guides 3VP [Gridz]') &&
      opened.vpShown.length === 3 && opened.vpStates.every((text) => text === '✓'), opened],
    ['a preview is drawn, Preview enabled', openedPaths.names.includes('preview [Gridz]') && !opened.previewDisabled,
      openedPaths.names],
    ['2 vanishing points: VP 3 hidden, guides kept', two.vpShown.join() === '1,2', two],
    ['Preview then reads Guides', previewing.previewLabel === 'Guides', previewing],
    ['Cancel deletes the guides and the preview, back on Settings', !cancelled.paths.names.some((name) =>
      name.startsWith('guides') || name.startsWith('preview')) && !cancelled.panel.buttons.perspMatchBtn.includes('active'),
      cancelled.paths.names],
  ]);
}

async function main() {
  const target = await panelTarget();
  const session = await connect(target.webSocketDebuggerUrl);
  const steps = [];
  fileSystem.mkdirSync(outFolder, { recursive: true });

  async function step(name, expectations) {
    await wait(SETTLE_MS);
    const panel = await readPanel(session);
    const paths = await readPaths(session);
    const image = await screenshot(session, `${steps.length + 1}-${name}`);
    const checks = expectations({ ...panel, paths }).map(([label, isOk, seen]) => ({ label, isOk, seen }));
    steps.push({ step: name, ...panel, paths, image, checks });

    return { ...panel, paths };
  }

  // The checkout as it is now, from a clean panel: the page and the host
  // script reloaded (a panel left mid-Grab would skew every step).
  await session.send('Page.reload', { ignoreCache: true });
  await wait(RELOAD_MS);
  const reloaded = await host(session, `$.evalFile(${JSON.stringify(HOST_SCRIPT)}); typeof Gridz.construct`);
  if (reloaded !== 'function') {
    throw new Error(`host script not reloaded from ${HOST_SCRIPT}: ${reloaded}`);
  }
  // The panel window is not focused while a script drives it: without this,
  // focus and blur fire no events and typed values are never read.
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // Dialogs would block the panel or Photoshop: recorded instead of shown.
  await evaluate(session, `window.gridzTestDialogs = [];
    window.alert = (message) => { window.gridzTestDialogs.push('alert: ' + message); };
    window.confirm = (message) => { window.gridzTestDialogs.push('confirm: ' + message); return true; };`);
  const dialogMode = String(await host(session, 'var mode = String(app.displayDialogs); app.displayDialogs = DialogModes.NO; mode'));
  try {
    await scenario(session, step);
  } finally {
    await host(session, 'app.activeDocument.close(SaveOptions.DONOTSAVECHANGES)');
    await host(session, `app.displayDialogs = ${dialogMode.startsWith('DialogModes.') ? dialogMode : 'DialogModes.ALL'}`);
    session.close();
  }
  fileSystem.writeFileSync(path.join(outFolder, 'report.json'), JSON.stringify(steps, null, 2));
  const checks = steps.flatMap((ran) => ran.checks.map((check) => ({ step: ran.step, ...check })));
  checks.forEach((check) => console.log(`${check.isOk ? 'ok  ' : 'FAIL'} ${check.step}: ${check.label}` +
    (check.isOk ? '' : ` (saw ${JSON.stringify(check.seen)})`)));
  steps.filter((ran) => ran.dialogs.length).forEach((ran) => console.log(`     ${ran.step} dialogs: ${ran.dialogs.join(' / ')}`));
  const failed = checks.filter((check) => !check.isOk).length;
  console.log(`panel: ${failed} of ${checks.length} checks failed; screenshots and report.json in ${outFolder}`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(`panel: ${error.message}`);
  process.exitCode = 1;
});
