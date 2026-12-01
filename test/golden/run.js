// Golden test of the CEP host (Host/hostScript.jsx) against expected.json.
// Run with --record to rewrite expected.json (only when a change is intended).
const { runGolden } = require('./checks.js');
const { createCepHost } = require('./hosts.js');

runGolden(createCepHost, { isRecording: process.argv.includes('--record') }).catch((error) => {
  console.error(error);
  process.exit(1);
});
