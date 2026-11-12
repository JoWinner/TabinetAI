const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildSandboxConfiguration } = require('../services/creator-build/sandbox.cjs');

test('the build sandbox maps only a read-only input, a read-only seed and a per-job result', () => {
  const configuration = buildSandboxConfiguration({
    input: 'C:\\Jobs\\job A&1\\input',
    seed: 'C:\\Seeds\\official',
    output: 'C:\\Jobs\\job A&1\\output',
  });
  assert.match(configuration, /<Networking>Disable<\/Networking>/);
  assert.match(configuration, /<ClipboardRedirection>Disable<\/ClipboardRedirection>/);
  assert.match(configuration, /<ProtectedClient>Enable<\/ProtectedClient>/);
  assert.match(configuration, /job A&amp;1/);
  assert.equal((configuration.match(/<ReadOnly>true<\/ReadOnly>/g) ?? []).length, 2);
  assert.equal((configuration.match(/<ReadOnly>false<\/ReadOnly>/g) ?? []).length, 1);
});
