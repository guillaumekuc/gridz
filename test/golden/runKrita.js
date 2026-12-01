// Golden test of the Krita host (gridz-krita/gridz/host.js, the CEP facade on
// the Krita adapter) against the same expected.json as CEP.
const { runGolden } = require('./checks.js');
const { createKritaHost } = require('./hosts.js');

console.log('golden (Krita host):');
runGolden(createKritaHost).catch((error) => {
  console.error(error);
  process.exit(1);
});
