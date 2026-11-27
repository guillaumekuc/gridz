// A regex is a named const (`const FRONTMATTER = /^---.../`), never inline:
// the name says what it matches.
function isRegExpCall(node) {
  return (
    (node.type === 'NewExpression' || node.type === 'CallExpression') &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'RegExp'
  );
}

// ExtendScript is ES3: no const there, so a named var counts.
function isNamed(node, allowedKinds) {
  const parent = node.parent;

  return (
    parent.type === 'VariableDeclarator' &&
    parent.init === node &&
    allowedKinds.includes(parent.parent.kind)
  );
}

module.exports = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Regexes are named consts, not inline literals' },
    schema: [],
  },
  create(context) {
    const isEs3 = context.languageOptions.ecmaVersion < 2015;
    const allowedKinds = isEs3 ? ['const', 'var'] : ['const'];
    function check(node) {
      if (!isNamed(node, allowedKinds)) {
        context.report({
          node,
          message: 'Name this regex: const NAME = /.../ (what it matches).',
        });
      }
    }

    return {
      Literal(node) {
        if (node.regex) {
          check(node);
        }
      },
      NewExpression(node) {
        if (isRegExpCall(node)) {
          check(node);
        }
      },
      CallExpression(node) {
        if (isRegExpCall(node)) {
          check(node);
        }
      },
    };
  },
};
