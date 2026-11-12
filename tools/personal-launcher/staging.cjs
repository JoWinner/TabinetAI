const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');

async function archiveDigest(file) {
  if (!(await lstat(file)).isFile()) throw new Error('The staged archive is unavailable.');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

function createPackageStaging({ root, client }) {
  const base = path.resolve(root);

  function directoryFor(payload) {
    return path.join(base, payload.candidateId + '-' + payload.packageDigest);
  }

  async function verifyLocal(proposal, payload) {
    const directory = directoryFor(payload);
    if (!(await lstat(directory)).isDirectory()) throw new Error('The staged build directory is unavailable.');
    const manifest = JSON.parse(await readFile(path.join(directory, 'manifest.json'), 'utf8'));
    client.verifyApproval(proposal, manifest);
    if (await archiveDigest(path.join(directory, 'package.zip')) !== payload.packageDigest) {
      throw new Error('The staged archive no longer matches the signed digest.');
    }
    return { directory, digest: payload.packageDigest, candidateId: payload.candidateId };
  }

  async function verify(proposal) {
    const { payload } = await client.approvedManifest(proposal);
    return verifyLocal(proposal, payload);
  }

  async function stage(proposal) {
    const { manifest, payload } = await client.approvedManifest(proposal);
    const directory = directoryFor(payload);
    try {
      return await verifyLocal(proposal, payload);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await mkdir(base, { recursive: true, mode: 0o700 });
    const temporary = await mkdtemp(path.join(base, '.download-'));
    try {
      await client.downloadArchive(payload, path.join(temporary, 'package.zip'));
      await writeFile(path.join(temporary, 'manifest.json'), JSON.stringify(manifest), {
        flag: 'wx', mode: 0o600, flush: true,
      });
      try {
        await rename(temporary, directory);
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code)) throw error;
      }
      return await verifyLocal(proposal, payload);
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }

  return { stage, verify };
}

module.exports = { createPackageStaging, archiveDigest };
