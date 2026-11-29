// The Gridz panel in a live Photoshop, driven over CEP remote debugging: a new
// document, the panel's Generate clicked, its fields read, the grid path
// checked, the panel screenshotted to test/panel/out.
// Needs: PlayerDebugMode 1 (HKCU\Software\Adobe\CSXS.11), the dev-only
// com.guillaumekuc.gridz/.debug file (port 8088, git-ignored, never released),
// Photoshop running with the Gridz panel open (Window > Extensions > Gridz).
//   node test/panel/run.js
const fileSystem = require('fs');
const path = require('path');

const DEBUG_PORT = 8088;
const PANEL_PAGE = 'index.html';
const SETTLE_MS = 1500;
const REQUEST_TIMEOUT_MS = 60000;
const FIELDS = ['cvx', 'cvy', 'fov', 'fLength', 'rx', 'ry', 'rz'];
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

  return file;
}

function readFields(session) {
  return evaluate(session, `(${JSON.stringify(FIELDS)}).reduce((values, id) => ` +
    `Object.assign(values, { [id]: document.getElementById(id).value }), {})`);
}

async function main() {
  const target = await panelTarget();
  const session = await connect(target.webSocketDebuggerUrl);
  const report = { steps: [] };
  fileSystem.mkdirSync(outFolder, { recursive: true });
  try {
    await host(session, "app.documents.add(new UnitValue(1920, 'px'), new UnitValue(1080, 'px'), 72, 'Gridz panel test')");
    // The panel reacts to the new document (gridCheck, default values).
    await wait(SETTLE_MS);
    report.steps.push({ step: 'new document', fields: await readFields(session), image: await screenshot(session, '1-new-document') });
    await evaluate(session, "document.getElementById('generate').click()");
    await wait(SETTLE_MS);
    report.steps.push({
      step: 'generate',
      fields: await readFields(session),
      gridSubPaths: Number(await host(session, "(function () { try { return app.activeDocument.pathItems.getByName('Gridz').subPathItems.length; } catch (missing) { return 0; } }())")),
      image: await screenshot(session, '2-generate'),
    });
  } finally {
    await host(session, 'app.activeDocument.close(SaveOptions.DONOTSAVECHANGES)');
    session.close();
  }
  fileSystem.writeFileSync(path.join(outFolder, 'report.json'), JSON.stringify(report, null, 2));
  const generated = report.steps[1];
  console.log(`panel: Generate drew ${generated.gridSubPaths} sub paths; fields ${JSON.stringify(generated.fields)}`);
  console.log(`  screenshots in ${outFolder}`);
  // A grid is the four handles plus rays: four alone draws nothing visible.
  process.exitCode = generated.gridSubPaths > 4 ? 0 : 1;
}

main().catch((error) => {
  console.error(`panel: ${error.message}`);
  process.exitCode = 1;
});
