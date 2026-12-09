// The panel's one door to the host (Facade over the facade): CEP's
// evalScript('Gridz.update()') becomes bridge.call('update'). UXP lets a
// plugin change a document only inside core.executeAsModal, and two modal
// scopes never overlap, so calls queue and each runs in its own scope; the
// adapter gets that scope's context for history steps.
// photoshopModule: require('photoshop'), or a stub in the tests.
const core = require('./core.js');
const { createPhotoshop } = require('./photoshop.js');
const { createGridz } = require('./gridz.js');
const { createEvents } = require('./events.js');

const COMMAND_NAME = 'Gridz';

/** @param {typeof import('photoshop')} photoshopModule */
function createBridge(photoshopModule) {
  const events = createEvents();
  const photoshop = createPhotoshop(photoshopModule, events);
  const gridz = createGridz(core, photoshop);
  let queue = Promise.resolve();

  async function runModal(name, args) {
    if (typeof gridz[name] !== 'function') {
      throw new Error(`Gridz: no host call ${name}`);
    }

    return photoshopModule.core.executeAsModal(async (context) => {
      photoshop.setContext(context);
      try {
        return await gridz[name](...args);
      } finally {
        photoshop.setContext(null);
      }
    }, { commandName: COMMAND_NAME });
  }

  // Resolves with the call's answer; a failed call is logged and rejects,
  // without stopping the ones queued after it.
  /**
   * @template {HostCallName} Name
   * @param {Name} name
   * @param {HostArgs<Name>} args
   * @returns {HostAnswer<Name>}
   */
  function call(name, ...args) {
    const result = queue.then(() => runModal(name, args));
    queue = result.catch((error) => console.error(`Gridz.${name}:`, error));

    return result;
  }

  return {
    call,
    addEventListener: events.addEventListener,
    removeEventListener: events.removeEventListener,
    gridz,
  };
}

module.exports = { createBridge };
