// Golden test of the UXP host (com.guillaumekuc.gridz-uxp/host) against the
// same expected.json as CEP: the fork must draw what CEP 2.0 draws.
const { runGolden } = require('./checks.js');
const { createUxpHost } = require('./hosts.js');

console.log('golden (UXP host):');
runGolden(createUxpHost).catch((error) => {
  console.error(error);
  process.exit(1);
});
