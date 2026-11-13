const assert = require('node:assert/strict');
const { lstatSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { buildSandboxConfiguration } = require('../services/creator-build/sandbox.cjs');
const { createSandboxLauncher } = require('../tools/personal-launcher/sandbox-managed.cjs');
const { sandboxSessionStatus } = require('../tools/personal-launcher/windows-sandbox.cjs');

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

const sandboxAlias = process.platform === 'win32' && process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'wsb.exe') : undefined;

test('the managed launcher recognizes an installed Windows Sandbox app alias', {
  skip: !sandboxAlias || !lstatSync(sandboxAlias, { throwIfNoEntry: false }),
}, () => {
  assert.equal(createSandboxLauncher({ sandboxCli: sandboxAlias, root: '' }).available(), true);
});

test('Windows inventory distinguishes a build, personal session, other session and stopped record', () => {
  const personal = 'a15568e5-35da-49c3-b866-6ab2c95cd8d8';
  const build = 'b15568e5-35da-49c3-b866-6ab2c95cd8d8';
  const other = 'c15568e5-35da-49c3-b866-6ab2c95cd8d8';
  const inventory = (...entries) => JSON.stringify({ WindowsSandboxEnvironments: entries });
  assert.equal(sandboxSessionStatus(inventory({ Id: personal }), personal, build), 'personal');
  assert.equal(sandboxSessionStatus(inventory({ Id: build, State: 'Running' }), personal, build), 'building');
  assert.equal(sandboxSessionStatus(inventory({ Id: other }), personal, build), 'other');
  assert.equal(sandboxSessionStatus(inventory({ Id: personal, State: 'Stopped' }), personal, build), 'closed');
  assert.equal(sandboxSessionStatus(inventory(), personal, build), 'closed');
  assert.throws(() => sandboxSessionStatus('{"error":"access denied"}', personal, build));
});
