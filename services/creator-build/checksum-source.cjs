const { parse } = require('acorn');

const checksumSource = 'electron/creator/personal-checksum.mjs';
const operators = new Set(['+', '-', '*', '%', '&', '|', '^', '<<', '>>', '>>>']);

// Only straight-line integer arithmetic can enter the packaged main process.
function validateChecksumSource(source) {
  const reject = () => { throw Error('The checksum change must contain only a bounded arithmetic function.'); };
  if (typeof source !== 'string' || source.length > 4096) reject();
  const tree = parse(source, { ecmaVersion: 2022, sourceType: 'module', onComment: reject });
  const entry = tree.body[0];
  const fn = entry?.declaration;
  if (tree.body.length !== 1 || entry.type !== 'ExportNamedDeclaration' || fn?.type !== 'FunctionDeclaration'
      || fn.id?.name !== 'update' || fn.async || fn.generator || fn.params.length !== 2
      || !fn.params.every((p, i) => p.type === 'Identifier' && p.name === ['state', 'byte'][i])) reject();
  const names = new Set(['state', 'byte']);
  function expression(node) {
    if (node?.type === 'Identifier' && names.has(node.name)) return;
    if (node?.type === 'Literal' && Number.isSafeInteger(node.value)) return;
    if (node?.type !== 'BinaryExpression' || !operators.has(node.operator)) reject();
    expression(node.left);
    expression(node.right);
  }
  const statements = fn.body.body;
  if (!statements.length || statements.length > 16) reject();
  for (const statement of statements.slice(0, -1)) {
    if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const' || statement.declarations.length !== 1) reject();
    const variable = statement.declarations[0];
    if (variable.id.type !== 'Identifier' || !/^[a-z][a-z0-9]*$/i.test(variable.id.name) || names.has(variable.id.name)) reject();
    expression(variable.init);
    names.add(variable.id.name);
  }
  const last = statements.at(-1);
  if (last.type !== 'ReturnStatement') reject();
  expression(last.argument);
}

module.exports = { checksumSource, validateChecksumSource };
