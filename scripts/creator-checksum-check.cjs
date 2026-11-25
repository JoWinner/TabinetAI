const assert = require('node:assert/strict');
const { test } = require('node:test');
const { validateChecksumSource } = require('../services/creator-build/checksum-source.cjs');

test('the official build has no checksum implementation and Creator can supply only scalar arithmetic', async () => {
  const { update } = await import('../electron/creator/personal-checksum.mjs');
  assert.equal(update(1, 42), undefined);
  const source = body => 'export function update(state, byte) {' + body + '}';
  validateChecksumSource(source('const a = state & 65535; return (a + byte) % 65521;'));
  for (const body of ['return process.env;', 'return eval(byte);', 'while (true) {} return 0;',
    'const a = () => state; return a();', 'return state + globalThis;', '/* transform */ return 1;']) {
    assert.throws(() => validateChecksumSource(source(body)));
  }
  assert.throws(() => validateChecksumSource(source('return byte;') + 'import "node:fs";'));
});
