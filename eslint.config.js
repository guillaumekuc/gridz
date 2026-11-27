// Code quality pass: each rule maps to one of User's Coding QC cards. Not
// automatable, so reviewed by hand: comments explain why, GoF patterns named.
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

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'docs/**',
      'style/**',
      'eslint.config.js',
      '**/CSInterface.js',
    ],
  },
  {
    files: ['com.guillaumekuc.gridz/Client/**/*.js'],
    languageOptions: {
      ecmaVersion: 2017,
      sourceType: 'script',
      globals: { ...globals.browser, CSInterface: 'readonly', SystemPath: 'readonly', CSEvent: 'readonly', $: 'readonly', jQuery: 'readonly' },
    },
    plugins: { style: stylePlugin },
    rules: qualityRules,
  },
  {
    files: ['com.guillaumekuc.gridz/Host/**/*.jsx'],
    languageOptions: {
      ecmaVersion: 3,
      sourceType: 'script',
      parserOptions: { ecmaFeatures: { jsx: false } },
      globals: {
        app: 'readonly', ActionReference: 'readonly', ActionDescriptor: 'readonly',
        executeAction: 'readonly', executeActionGet: 'readonly', DialogModes: 'readonly',
        charIDToTypeID: 'readonly', stringIDToTypeID: 'readonly', typeIDToStringID: 'readonly',
        CSXSEvent: 'readonly', ExternalObject: 'writable', PathPointInfo: 'readonly',
        SubPathInfo: 'readonly', PointKind: 'readonly', ShapeOperation: 'readonly',
        ToolType: 'readonly', Units: 'readonly', ResampleMethod: 'readonly',
        ActionList: 'readonly', UnitValue: 'readonly', $: 'readonly', alert: 'readonly',
      },
    },
    plugins: { style: stylePlugin },
    rules: qualityRules,
  },
  {
    files: ['test/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: globals.node },
    plugins: { style: stylePlugin },
    rules: qualityRules,
  },
];
