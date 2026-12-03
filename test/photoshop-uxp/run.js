// The UXP plugin in a live Photoshop through @bubblydoo/uxp-devtools-common
// (the library behind uxp-cli): loaded from the folder, its console and
// exceptions streamed here. Needs Photoshop open with Developer Mode on
// (%CommonProgramFiles%\Adobe\UXP\Developer\settings.json = {"developer": true},
// Photoshop restarted after). Not a golden test: the scenarios run in
// test/photoshop (CEP host, COM).
//   node test/photoshop-uxp/run.js           load, check it starts clean, unload
//   node test/photoshop-uxp/run.js --watch   stay loaded, stream the console until Ctrl+C
const path = require('path');
const assert = require('assert');

const pluginFolder = path.join(__dirname, '..', '..', 'com.guillaumekuc.gridz-uxp');
const SETTLE_MS = 1500;
const isWatch = process.argv.includes('--watch');

// The plugin's own state, read inside its execution context.
const PROBE = `(() => ({
  hostReady: typeof GridzPanel !== 'undefined' && Boolean(GridzPanel.host),
  documents: require('photoshop').app.documents.length,
  uxp: require('uxp').versions.uxp,
}))()`;

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function describeArgument(argument) {
  return argument.value !== undefined ? String(argument.value) : argument.description;
}

// Console calls, exceptions and log entries as lines (UXP replays the ones
// thrown before we attached when Runtime is enabled).
function collectMessages(cdp, onMessage) {
  cdp.Runtime.on('consoleAPICalled', (event) => {
    onMessage(`console.${event.type}`, event.args.map(describeArgument).join(' '));
  });
  cdp.Runtime.on('exceptionThrown', (event) => {
    const details = event.exceptionDetails;
    onMessage('exception', details.exception ? details.exception.description : details.text);
  });
  cdp.Log.on('entryAdded', (event) => onMessage(`log.${event.entry.level}`, event.entry.text));
}

async function connect(uxpDevtools) {
  const devtools = await uxpDevtools.setupDevtoolsConnection(pluginFolder);
  const session = await uxpDevtools.setupCdpSession(devtools.url);
  const messages = [];
  collectMessages(session.cdp, (kind, text) => {
    messages.push({ kind, text });
    if (isWatch) {
      console.log(`[${kind}] ${text}`);
    }
  });
  const context = await uxpDevtools.waitForExecutionContextCreated(session.cdp, () =>
    uxpDevtools.setupCdpSessionWithUxpDefaults(session.cdp),
  );
  const disconnect = async () => {
    await session.cdp.close().catch(() => {});
    await devtools.teardown();
  };

  return { cdp: session.cdp, context, devtools, messages, disconnect };
}

async function probe(connection) {
  const answer = await connection.cdp.Runtime.evaluate({
    contextId: connection.context.id,
    expression: PROBE,
    returnByValue: true,
  });
  assert.ok(!answer.exceptionDetails, `probe threw: ${answer.exceptionDetails && answer.exceptionDetails.text}`);

  return answer.result.value;
}

async function check(connection) {
  await wait(SETTLE_MS);
  const state = await probe(connection);
  const exceptions = connection.messages.filter((message) => message.kind === 'exception');
  exceptions.forEach((message) => console.error(message.text));
  assert.strictEqual(exceptions.length, 0, 'the plugin threw while loading (above)');
  assert.ok(state.hostReady, 'GridzPanel.host is not set: host.js did not finish');
  console.log(`photoshop-uxp: loaded clean in ${state.uxp}, host ready, ${state.documents} document(s) open`);
}

async function watch(connection) {
  console.log(`photoshop-uxp: loaded, DevTools at ${connection.devtools.url}`);
  console.log('Enter or Ctrl+C unloads the plugin.');
  await new Promise((resolve) => {
    ['SIGINT', 'SIGBREAK', 'SIGTERM'].forEach((signal) => process.once(signal, resolve));
    process.stdin.once('data', resolve);
  });
}

async function main() {
  const uxpDevtools = await import('@bubblydoo/uxp-devtools-common');
  const connection = await connect(uxpDevtools);
  try {
    await (isWatch ? watch(connection) : check(connection));
  } finally {
    await connection.disconnect();
  }
}

// The native DevTools helper keeps the process alive: exit explicitly.
main().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
