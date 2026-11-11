const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { buildPersonal } = require('../services/creator-build/worker.cjs');

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

test('a private build uses its own patches and carries them forward to the next base', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'tabinetai-creator-fixture-'));
  const official = path.join(directory, 'official');
  const workRoot = path.join(directory, 'jobs');
  try {
    await mkdir(official);
    git(official, 'init', '-b', 'main');
    git(official, 'config', 'user.name', 'Creator fixture');
    git(official, 'config', 'user.email', 'creator-fixture@example.invalid');
    await mkdir(path.join(official, 'src'));
    await writeFile(path.join(official, 'src', 'export.txt'), 'export heading\n');
    await writeFile(path.join(official, 'base.txt'), '2.4\n');
    git(official, 'add', '.');
    git(official, 'commit', '-m', 'Official 2.4');
    const base24 = git(official, 'rev-parse', 'HEAD');
    await writeFile(path.join(official, 'base.txt'), '2.5\n');
    git(official, 'add', '.');
    git(official, 'commit', '-m', 'Official 2.5');
    const base25 = git(official, 'rev-parse', 'HEAD');
    const officialRelease = (commit, version) => ({ id: 'stable-' + version, version, commit });
    const patch = Buffer.from([
      'diff --git a/src/export.txt b/src/export.txt',
      '--- a/src/export.txt',
      '+++ b/src/export.txt',
      '@@ -1 +1,2 @@',
      ' export heading',
      '+Alice summary',
      ''
    ].join('\n'));
    const digest = createHash('sha256').update(patch).digest('hex');
    const patches = new Map([['alice', new Map([[digest, patch]])]]);
    const build = (installationId, release, changeDigests, verify = () => {}) => buildPersonal({
      request: { installationId, releaseId: release.id, changeDigests },
      officialMirror: official,
      workRoot,
      resolveRelease: (id) => id === release.id ? release : undefined,
      loadPatch: (owner, id) => patches.get(owner)?.get(id),
      allowedFiles: ['src/export.txt'],
      packageCandidate: async ({ checkout }) => {
        const output = await readFile(path.join(checkout, 'src', 'export.txt'), 'utf8');
        const version = await readFile(path.join(checkout, 'base.txt'), 'utf8');
        verify({ output, version });
        return Buffer.from(version + output);
      },
    });
    const before = await build('alice', officialRelease(base24, '2.4'), [digest], ({ version, output }) => {
      assert.equal(version, '2.4\n');
      assert.match(output, /Alice summary/);
    });
    assert.equal(before.status, 'ready');
    assert.equal(before.baseCommit, base24);
    assert.equal(before.packageDigest, createHash('sha256').update(before.archive).digest('hex'));
    const after = await build('alice', officialRelease(base25, '2.5'), [digest], ({ version, output }) => {
      assert.equal(version, '2.5\n');
      assert.match(output, /Alice summary/);
    });
    assert.equal(after.status, 'ready');
    assert.equal(after.baseCommit, base25);
    const other = await build('bob', officialRelease(base25, '2.5'), [digest]);
    assert.equal(other.status, 'blocked');
    assert.equal(other.archive, undefined);
    const failed = await build('alice', officialRelease(base25, '2.5'), [digest], () => {
      throw new Error('Independent behavior check failed');
    });
    assert.equal(failed.status, 'blocked');
    assert.equal(failed.archive, undefined);
    assert.equal(git(official, 'rev-parse', 'HEAD'), base25);
    assert.equal(git(official, 'status', '--porcelain'), '');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
