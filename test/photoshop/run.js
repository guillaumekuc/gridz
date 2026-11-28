// Golden test in a live Photoshop 2023: every golden scenario replayed on a
// real document through COM, its paths and alerts compared with the Node
// stub's. Needs Photoshop free (a modal dialog blocks COM).
//   node test/photoshop/run.js          run in Photoshop
//   node test/photoshop/run.js --stub   run harness.jsx against the stub (self-test, no Photoshop)
//   --only <n>                          first n scenarios
//   --images                            also print each grid and save it as out/images/<id>.png (live only)
const fileSystem = require('fs');
const path = require('path');
const childProcess = require('child_process');
const scenarios = require('../golden/scenarios.js');
const hostSource = require('../golden/hostSource.js');
const scenarioSteps = require('./scenarioSteps.js');
const compare = require('./compare.js');
const stubPhotoshop = require('./stubPhotoshop.js');

const outFolder = path.join(__dirname, 'out');
const imageFolder = path.join(outFolder, 'images');
const harnessFile = path.join(__dirname, 'harness.jsx');
const bridgeFile = path.join(__dirname, 'photoshop.ps1');
const BACKSLASH = /\\/g;
const hostFile = path.join(__dirname, '..', '..', 'com.guillaumekuc.gridz', 'Host', 'hostScript.jsx');

function optionValue(name) {
  const index = process.argv.indexOf(name);

  return index === -1 ? undefined : process.argv[index + 1];
}

// Documents saved by Gridz 1.x, whose Gridz path has a fifth point (bVP).
// Photoshop only: the golden stub test has no 1.x documents.
function legacyScenarios() {
  return scenarios
    .buildScenarios()
    .filter((scenario) => scenario.kind === 'grab' && scenario.move.handles.length === 0)
    .map(({ move, ...scenario }) => ({ ...scenario, kind: 'legacy' }));
}

function buildAll() {
  const source = hostSource.readHostSource();
  const count = Number(optionValue('--only') ?? Infinity);

  return [...scenarios.buildScenarios(), ...legacyScenarios()]
    .slice(0, count)
    .map((scenario, index) => scenarioSteps.buildScenario(scenario, source, index));
}

// The script Photoshop runs: the scenarios as a literal, then the harness.
function writeRunScript(built, hasImages) {
  const input = {
    hostFile: hostFile.replace(BACKSLASH, '/'),
    imageFolder: hasImages ? imageFolder.replace(BACKSLASH, '/') : undefined,
    scenarios: built.map(({ id, canvas, steps }) => ({ id, canvas, steps })),
  };
  if (hasImages) {
    fileSystem.rmSync(imageFolder, { recursive: true, force: true });
    fileSystem.mkdirSync(imageFolder, { recursive: true });
  }
  const script = `var GRIDZ_TEST = ${JSON.stringify(input)};\n${fileSystem.readFileSync(harnessFile, 'utf8')}`;
  const runFile = path.join(outFolder, 'run.jsx');
  fileSystem.mkdirSync(outFolder, { recursive: true });
  fileSystem.writeFileSync(runFile, script);

  return runFile;
}

function runInPhotoshop(runFile) {
  const output = childProcess.execFileSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', bridgeFile, runFile],
    { encoding: 'utf8', maxBuffer: 1 << 28 },
  );

  return JSON.parse(output);
}

function main() {
  const built = buildAll();
  const isStub = process.argv.includes('--stub');
  const hasImages = !isStub && process.argv.includes('--images');
  const runFile = writeRunScript(built, hasImages);
  const results = isStub ? stubPhotoshop.runHarness(runFile) : runInPhotoshop(runFile);
  const report = compare.compareAll(built, results);
  fileSystem.writeFileSync(path.join(outFolder, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`photoshop${isStub ? ' (stub)' : ''}: ${report.passed}/${report.total} scenarios match`);
  for (const failure of report.failures.slice(0, 10)) {
    console.log(`  ${failure.id}: ${failure.reason}`);
  }
  if (hasImages) {
    const imageErrors = results.filter((result) => result.image?.startsWith('error'));
    console.log(`images: ${imageFolder} (${results.length - imageErrors.length} saved)`);
    for (const result of imageErrors.slice(0, 10)) {
      console.log(`  ${result.id}: ${result.image}`);
    }
  }
  process.exitCode = report.failures.length > 0 ? 1 : 0;
}

main();
