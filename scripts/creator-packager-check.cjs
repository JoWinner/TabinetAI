const assert = require('node:assert/strict');
const { mkdtemp, mkdir, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { test } = require('node:test');
const { sha256 } = require('../services/creator-build/source.cjs');
const { createWindowsPackager } = require('../services/creator-build/windows.cjs');

test('the Windows packager uses a lockfile-matched seed and requires independent verification', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'tabinetai-packager-fixture-'));
  try {
    const checkout = path.join(root, 'checkout');
    const dependencySeed = path.join(root, 'seed');
    await mkdir(checkout);
    await mkdir(dependencySeed);
    await writeFile(path.join(dependencySeed, 'placeholder'), 'deps');
    const lock = Buffer.from('locked dependencies');
    await writeFile(path.join(checkout, 'package-lock.json'), lock);
    await writeFile(path.join(checkout, 'package.json'), '{"version":"2.5.0"}');
    const commands = [];
    let allow = false;
    const packageCandidate = createWindowsPackager({
      npmCli: path.join(root, 'npm-cli.js'),
      dependencySeed, lockDigest: sha256(lock),
      verifyCandidate: async ({ appDirectory }) => {
        assert.match(appDirectory, /win-unpacked$/);
        if (!allow) throw new Error('Fixture check rejected output');
      },
      run: async (command, args) => {
        commands.push([command, ...args]);
        if (args[1] === 'run') {
          const output = path.join(checkout, 'release', '2.5.0', 'win-unpacked');
          await mkdir(output, { recursive: true });
          await writeFile(path.join(output, 'TabinetAI.exe'), 'fixture program');
        } else {
          await writeFile(args[2], 'fixture archive');
        }
      },
    });
    await assert.rejects(packageCandidate({ checkout }), /Fixture check rejected/);
    assert.equal(commands.length, 1, 'a failed check prevents archiving');
    allow = true;
    assert.deepEqual(await packageCandidate({ checkout }), Buffer.from('fixture archive'));
    await writeFile(path.join(checkout, 'package-lock.json'), 'changed lock');
    await assert.rejects(packageCandidate({ checkout }), /lockfile/);
    assert.equal(commands.length, 3);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
