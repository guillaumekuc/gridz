// Code quality pass: each rule maps to one of User's Coding QC cards. Not
// automatable, so reviewed by hand: comments explain why, GoF patterns named.
// Scope (round 1): core/ (the maths, reused by later hosts), tests and build
// get every rule; the CEP glue (panel, Photoshop calls) the cheap ones.
const globals = require('globals');
const stylePlugin = require('./style/plugin.js');
const glossary = require('./style/glossary.js');
const terseNames = require('./style/terseNames.js');

const qualityRules = {
  // Descriptive names, not terse ones
  'id-length': ['error', { min: 3, exceptions: glossary, properties: 'never' }],
  'id-denylist': ['error', ...terseNames],
  // camelCase
  camelcase: ['error', { properties: 'never' }],
  // Booleans: isX / hasX
  'style/boolean-prefix': 'error',
  // K&R braces, always explicit
  'brace-style': ['error', '1tbs', { allowSingleLine: true }],
  curly: ['error', 'all'],
  // Tiny functions, 60-line cap
  'max-lines-per-function': [
    'error',
    { max: 60, skipBlankLines: true, skipComments: true },
  ],
  // Guard clauses / early returns
  'no-else-return': ['error', { allowElseIf: false }],
  'no-lonely-if': 'error',
  'max-depth': ['error', 2],
  // Granular files
  'max-lines': ['error', { max: 1000, skipBlankLines: true, skipComments: true }],
  // Avoid globals
  'no-implicit-globals': 'error',
  'no-global-assign': 'error',
  'no-undef': 'error',
  // Name your regexes
  'style/named-regex': 'error',
  // Functions as blocks: guards, setup, core logic, return
  'style/function-blocks': 'error',
};

// CEP is replaced by UXP later: its glue keeps long functions.
const glueRules = { ...qualityRules, 'max-lines-per-function': 'off' };

const photoshopGlobals = {
  app: 'readonly', ActionReference: 'readonly', ActionDescriptor: 'readonly',
  executeAction: 'readonly', executeActionGet: 'readonly', DialogModes: 'readonly',
  charIDToTypeID: 'readonly', stringIDToTypeID: 'readonly', typeIDToStringID: 'readonly',
  CSXSEvent: 'readonly', ExternalObject: 'writable', PathPointInfo: 'readonly',
  SubPathInfo: 'readonly', PointKind: 'readonly', ShapeOperation: 'readonly',
  Units: 'readonly', TypeUnits: 'readonly', ResampleMethod: 'readonly', alert: 'readonly',
  PNGSaveOptions: 'readonly', Extension: 'readonly', ElementPlacement: 'readonly',
};

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'test/photoshop/out/**',
      'docs/**',
      'style/**',
      'eslint.config.js',
      '**/CSInterface.js',
      // Built from Host/gridz.jsx, Host/photoshop.jsx and core/.
      'com.guillaumekuc.gridz/Host/hostScript.jsx',
      // Built from core/.
      'com.guillaumekuc.gridz-uxp/host/core.js',
      'com.guillaumekuc.gridz-uxp/js/icons.js',
      // Built from core/, gridz-krita/src/ and Host/gridz.jsx.
      'gridz-krita/gridz/host.js',
    ],
  },
  {
    files: ['com.guillaumekuc.gridz/Client/**/*.js'],
    languageOptions: {
      ecmaVersion: 2017,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        CSInterface: 'readonly',
        CSEvent: 'readonly',
        GridzPanel: 'writable',
      },
    },
    plugins: { style: stylePlugin },
    rules: glueRules,
  },
  {
    files: ['core/**/*.js'],
    languageOptions: {
      ecmaVersion: 3,
      sourceType: 'script',
      globals: { Gridz: 'writable' },
    },
    plugins: { style: stylePlugin },
    rules: qualityRules,
  },
  {
    files: ['com.guillaumekuc.gridz/Host/**/*.jsx'],
    ignores: ['com.guillaumekuc.gridz/Host/hostScript.jsx'],
    languageOptions: {
      ecmaVersion: 3,
      sourceType: 'script',
      globals: { ...photoshopGlobals, Gridz: 'writable' },
    },
    plugins: { style: stylePlugin },
    rules: glueRules,
  },
  {
    // Run by Photoshop itself (test/photoshop): ExtendScript, like the host.
    files: ['test/**/*.jsx'],
    languageOptions: {
      ecmaVersion: 3,
      sourceType: 'script',
      globals: {
        ...photoshopGlobals, $: 'readonly', File: 'readonly', NewDocumentMode: 'readonly',
        SaveOptions: 'readonly', GRIDZ_TEST: 'readonly',
      },
    },
    plugins: { style: stylePlugin },
    rules: glueRules,
  },
  {
    // The UXP panel: the CEP panel's scripts, CSInterface replaced by host.js.
    files: ['com.guillaumekuc.gridz-uxp/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, require: 'readonly', GridzPanel: 'writable' },
    },
    plugins: { style: stylePlugin },
    rules: glueRules,
  },
  {
    // Run in Chrome by test/panel-uxp/smoke.js, before the panel's scripts.
    files: ['test/panel-uxp/requireShim.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'script', globals: globals.browser },
    plugins: { style: stylePlugin },
    rules: qualityRules,
  },
  {
    // The UXP fork of the host (Host/gridz.jsx): the facade keeps CEP's long
    // functions for now, so it gets the glue rules.
    files: ['com.guillaumekuc.gridz-uxp/host/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { ...globals.node } },
    plugins: { style: stylePlugin },
    rules: glueRules,
  },
  {
    // The Krita adapter: run with the CEP facade in Krita's QJSEngine, ES5
    // (getters) over the Python object kritaNative.
    files: ['gridz-krita/src/**/*.js'],
    languageOptions: {
      ecmaVersion: 5,
      sourceType: 'script',
      globals: { Gridz: 'writable', kritaNative: 'readonly' },
    },
    plugins: { style: stylePlugin },
    rules: glueRules,
  },
  {
    files: ['test/**/*.js', 'build/**/*.js'],
    ignores: ['test/panel-uxp/requireShim.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: globals.node },
    plugins: { style: stylePlugin },
    rules: qualityRules,
  },
];
