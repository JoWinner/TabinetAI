const { randomUUID } = require('node:crypto');
const { constants } = require('node:fs');
const { copyFile, link, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { idPattern, sha256Pattern } = require('../../shared/creator/manifest.cjs');
const { createPersonalLauncher } = require('./launcher.cjs');
const { archiveDigest } = require('./staging.cjs');

function buildName(id, digest) {
  if (typeof id !== 'string' || typeof digest !== 'string' || !idPattern.test(id) || !sha256Pattern.test(digest)) {
    throw new Error('Invalid personal build identity');
  }
  return id + '-' + digest;
}

function createManagedInstallation({ root, staging, installationId, publicKey, now = Date.now, probe, open }) {
  if (typeof installationId !== 'string' || !idPattern.test(installationId)) {
    throw new Error('Invalid installation identity');
  }
  const base = path.resolve(root, installationId);
  const journal = path.join(base, 'journal');
  const packages = path.join(base, 'packages');

  function archiveFor(build) {
    return path.join(packages, buildName(build.id, build.digest), 'package.zip');
  }

  async function readState() {
    await mkdir(journal, { recursive: true, mode: 0o700 });
    const last = (await readdir(journal)).filter(file => /^\d{16}\.json$/.test(file)).sort().at(-1);
    if (!last) return { sequence: 0, active: null, previous: null, highestRevision: 0 };
    const state = JSON.parse(await readFile(path.join(journal, last), 'utf8'));
    if (state.sequence !== Number(last.slice(0, 16))) throw new Error('Invalid personal version journal');
    return state;
  }

  async function writeState(next, previous) {
    const sequence = previous.sequence + 1;
    const final = path.join(journal, String(sequence).padStart(16, '0') + '.json');
    const temporary = path.join(journal, '.' + randomUUID());
    try {
      await writeFile(temporary, JSON.stringify({ ...next, sequence }), { flag: 'wx', mode: 0o600, flush: true });
      // Atomic no-replace publication prevents another launcher committing from the same snapshot.
      await link(temporary, final);
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('The selected version changed. Review the current version and retry.');
      throw error;
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async function verifyRetained(build) {
    return await archiveDigest(archiveFor(build)) === build.digest;
  }

  const policy = createPersonalLauncher({
    installationId, publicKey, now, readState, writeState,
    verifyStaged: (_id, _digest, build) => verifyRetained(build),
    checkReady: (_id, build) => probe({ build, archive: archiveFor(build) }),
  });

  async function activate(id, digest) {
    const source = path.resolve(staging, buildName(id, digest));
    if (!(await lstat(source)).isDirectory()) throw new Error('The staged build directory is unavailable');
    const manifest = JSON.parse(await readFile(path.join(source, 'manifest.json'), 'utf8'));
    return policy.activate(manifest, async (build) => {
      if (build.id !== id || build.digest !== digest) throw new Error('The signed build differs from the selected build');
      const archive = path.join(source, 'package.zip');
      if (await archiveDigest(archive) !== build.digest) throw new Error('Personal package digest does not match');
      await mkdir(packages, { recursive: true, mode: 0o700 });
      const temporary = await mkdtemp(path.join(packages, '.install-'));
      try {
        const copy = path.join(temporary, 'package.zip');
        await copyFile(archive, copy, constants.COPYFILE_EXCL);
        if (await archiveDigest(copy) !== build.digest) throw new Error('The copied package digest does not match');
        try {
          await rename(temporary, path.dirname(archiveFor(build)));
        } catch (error) {
          if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code) || !await verifyRetained(build)) throw error;
        }
      } finally {
        await rm(temporary, { recursive: true, force: true });
      }
    });
  }

  async function launch(handoff) {
    const { active } = await readState();
    if (!active) throw new Error('No personal build is active');
    if (handoff && handoff.buildId !== active.id) throw new Error('The active version changed before transfer.');
    if (!await verifyRetained(active)) throw new Error('The selected package digest does not match');
    const profile = path.join(base, 'profiles', buildName(active.id, active.digest));
    await mkdir(profile, { recursive: true, mode: 0o700 });
    return open({ build: active, archive: archiveFor(active), profile, handoff });
  }

  return { activate, rollback: policy.rollback, status: readState, launch };
}

module.exports = { createManagedInstallation };
