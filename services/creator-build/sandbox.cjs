const { execFile } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { promisify } = require('node:util');
const { offlineSandboxConfiguration, sandboxCliAvailable, stopOwnedSandbox, sandboxSessionStatus } = require('../../tools/personal-launcher/windows-sandbox.cjs');
const { archiveDigest } = require('../../tools/personal-launcher/staging.cjs');
const { git, sha256 } = require('./source.cjs');
const { checksumSource, validateChecksumSource } = require('./checksum-source.cjs');
const { verificationCases } = require('./probe.cjs');
const { atomicWrite } = require('./jobs.cjs');

const execute = promisify(execFile);
const guestInput = 'C:\\TabinetCreatorInput';
const guestSeed = 'C:\\TabinetCreatorSeed';
const guestOutput = 'C:\\TabinetCreatorResult';
const timeoutMs = 20 * 60_000;

function buildSandboxConfiguration({ input, seed, output }) {
  return offlineSandboxConfiguration([
    { host: input, guest: guestInput, readOnly: true },
    { host: seed, guest: guestSeed, readOnly: true },
    { host: output, guest: guestOutput, readOnly: false },
  ], `powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ${guestInput}\\build.ps1`);
}

function runnerFailure(reason) {
  return Object.assign(new Error(reason), { creatorRunnerFailure: reason });
}

async function regularFile(file) {
  return (await lstat(file)).isFile();
}

function createSandboxPackager({ root, seedRoot, acceptanceCheck, sandboxCli, runnerSource = __dirname, run = execute }) {
  if (![root, seedRoot, acceptanceCheck, sandboxCli, runnerSource].every(value => typeof value === 'string' && path.isAbsolute(value))) {
    throw new Error('The Windows Sandbox adapter requires absolute job, seed, acceptance check, and CLI paths.');
  }
  let previous = Promise.resolve();
  const sessionFile = path.join(root, 'pending-build.json');

  async function recoverRunner() {
    const saved = await readFile(sessionFile, 'utf8').then(JSON.parse, error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!saved) return;
    if (!/^sandbox-[a-zA-Z0-9]+$/.test(saved.directory)) throw runnerFailure('sandbox-result-invalid');
    await stopOwnedSandbox(sandboxCli, saved.id, run).catch(() => { throw runnerFailure('sandbox-build-interrupted'); });
    await rm(path.join(root, saved.directory), { recursive: true, force: true });
    await rm(sessionFile, { force: true });
  }

  async function build({ checkout, release, onProgress = () => {} }) {
    if (!sandboxCliAvailable(sandboxCli)) {
      throw runnerFailure('windows-sandbox-unavailable');
    }
    const lockDigest = sha256(await readFile(path.join(checkout, 'package-lock.json')));
    if (release.lockDigest !== lockDigest || !/^v22\.\d+\.\d+$/.test(release.nodeVersion)
        || !/^[a-f0-9]{64}$/.test(release.seedDigest)) {
      throw runnerFailure('build-inputs-unpinned');
    }
    const checksum = !!git(checkout, ['diff', '--name-only', release.commit, 'HEAD', '--', checksumSource]).trim();
    if (checksum) validateChecksumSource(git(checkout, ['show', 'HEAD:' + checksumSource]));
    const registry = JSON.parse(git(checkout, ['show', 'HEAD:electron/creator/personal-text.json']));
    const lines = registry.capabilities?.length === 1;
    if (!require('node:util').isDeepStrictEqual(registry, { capabilities: lines
      ? [{ operation: 'Count nonblank lines', steps: ['split-lines', 'discard-blank', 'count'] }] : [] })) {
      throw runnerFailure('acceptance-check-failed');
    }
    const operations = { checksum, lines };
    const cases = verificationCases(operations);
    const seed = path.join(seedRoot, release.seedDigest);
    const seedArchive = path.join(seed, 'seed.tar');
    if (!await regularFile(seedArchive).catch(() => false)
        || await archiveDigest(seedArchive) !== release.seedDigest) {
      throw runnerFailure('build-seed-unavailable');
    }
    await mkdir(root, { recursive: true });
    await recoverRunner();
    const job = await mkdtemp(path.join(root, 'sandbox-'));
    let id = randomUUID();
    let requested = false;
    let stopped = false;
    try {
      const input = path.join(job, 'input');
      const output = path.join(job, 'output');
      await mkdir(input);
      await mkdir(output);
      const snapshot = path.join(input, 'source.tar');
      // Git archive reads the final committed tree and carries no checkout metadata or remotes.
      await run('git', ['-C', checkout, '-c', 'core.autocrlf=false', 'archive', '--format=tar', '--output=' + snapshot, 'HEAD'], {
        windowsHide: true, timeout: 60_000,
      });
      await Promise.all([
        ...['build.ps1', 'sandbox-guest.cjs', 'windows.cjs', 'source.cjs', 'probe.cjs'].map(file =>
          copyFile(path.join(runnerSource, file), path.join(input, file))),
        copyFile(acceptanceCheck, path.join(input, 'acceptance.cjs')),
        writeFile(path.join(input, 'job.json'), JSON.stringify({
          operations, lockDigest, nodeVersion: release.nodeVersion, seedDigest: release.seedDigest, officialCommit: release.commit,
          sourceDigest: await archiveDigest(snapshot),
        })),
      ]);
      onProgress('starting-sandbox');
      atomicWrite(sessionFile, JSON.stringify({ id, directory: path.basename(job) }));
      requested = true;
      const options = { windowsHide: true, timeout: 90_000 };
      await run(sandboxCli, ['start', '--id', id, '--config', buildSandboxConfiguration({ input, seed, output })], options)
        .then(() => run(sandboxCli, ['connect', '--id', id], options))
        .catch(() => { throw runnerFailure('windows-sandbox-start-failed'); });
      const deadline = Date.now() + timeoutMs;
      let lastStage;
      let lastInventory = Date.now();
      const statusFile = path.join(output, 'status.json');
      while (Date.now() < deadline) {
        const status = await readStatus(statusFile);
        if (status?.stage !== lastStage && ['preparing-inputs', 'packaging', 'verifying'].includes(status?.stage)) {
          lastStage = status.stage;
          onProgress(lastStage);
        }
        if (status?.stage === 'failed') {
          const knownReasons = ['acceptance-check-failed', 'sandbox-app-control-blocked', 'sandbox-blocked-esbuild', 'sandbox-blocked-app-builder', 'sandbox-blocked-electron'];
          throw runnerFailure(knownReasons.includes(status.reason) ? status.reason : 'sandbox-packaging-failed');
        }
        if (status?.stage === 'complete') {
          // Shut down the guest before reading results from its writable mapping.
          await stopOwnedSandbox(sandboxCli, id, run);
          stopped = true;
          const archivePath = path.join(output, 'package.zip');
          if (!await regularFile(archivePath) || (await lstat(archivePath)).size > 1024 ** 3
              || !/^[a-f0-9]{64}$/.test(status.digest) || !Array.isArray(status.checks)
              || !status.checks.length || !status.checks.every(check => typeof check === 'string' && check.length <= 240)) {
            throw runnerFailure('sandbox-result-invalid');
          }
          const archive = await readFile(archivePath);
          if (sha256(archive) !== status.digest) throw runnerFailure('sandbox-result-invalid');
          // A fresh verifier gets only the frozen archive and challenges. Expected answers stay on the host.
          const verification = path.join(job, 'verify-input');
          const result = path.join(job, 'verify-output');
          await mkdir(verification);
          await mkdir(result);
          const challenges = cases.map(probe => ({ ...probe, nonce: randomBytes(32).toString('hex') }));
          await writeFile(path.join(verification, 'package.zip'), archive, { flag: 'wx' });
          await copyFile(path.join(runnerSource, 'verify-archive.ps1'), path.join(verification, 'verify.ps1'));
          await writeFile(path.join(verification, 'probe.json'), JSON.stringify({
            digest: status.digest, cases: challenges.map(({ env, input, nonce }) => ({ env, input, nonce })),
          }));
          id = randomUUID();
          atomicWrite(sessionFile, JSON.stringify({ id, directory: path.basename(job) }));
          stopped = false;
          onProgress('verifying-archive');
          const config = offlineSandboxConfiguration([
            { host: verification, guest: guestInput, readOnly: true },
            { host: result, guest: guestOutput, readOnly: false },
          ], 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ' + guestInput + '\\verify.ps1');
          await run(sandboxCli, ['start', '--id', id, '--config', config], options)
            .then(() => run(sandboxCli, ['connect', '--id', id], options))
            .catch(() => { throw runnerFailure('windows-sandbox-start-failed'); });
          const end = Date.now() + 180_000;
          while (Date.now() < end) {
            const verified = await readStatus(path.join(result, 'status.json'));
            if (verified) {
              if (verified.stage !== 'complete' || !Array.isArray(verified.results)
                  || verified.results.length !== challenges.length
                  || challenges.some((probe, i) => verified.results[i] !== probe.nonce + ':' + probe.expected)) {
                throw runnerFailure('acceptance-check-failed');
              }
              return { archive, checks: ['Windows x64 package built offline', 'Browser workspace rendered in a fresh verifier',
                ...cases.map(probe => probe.check)] };
            }
            await delay(1000);
          }
          throw runnerFailure('sandbox-build-interrupted');
        }
        if (Date.now() - lastInventory >= 5000) {
          lastInventory = Date.now();
          const inventory = await run(sandboxCli, ['list', '--raw'], { windowsHide: true, timeout: 4000 }).catch(() => undefined);
          if (inventory && sandboxSessionStatus(inventory.stdout, undefined, id) !== 'building') throw runnerFailure('sandbox-build-interrupted');
        }
        await delay(1000);
      }
      throw runnerFailure('sandbox-build-interrupted');
    } finally {
      if (requested && !stopped) {
        stopped = await stopOwnedSandbox(sandboxCli, id, run).then(() => true, () => false);
      }
      if (stopped || !requested) {
        await rm(job, { recursive: true, force: true, maxRetries: 3, retryDelay: 250 });
        if (requested) await rm(sessionFile, { force: true });
      }
    }
  }

  return function packageCandidate(context) {
    const result = previous.then(() => build(context));
    previous = result.catch(() => {});
    return result;
  };
}

async function readStatus(file) {
  try {
    const info = await lstat(file);
    if (!info.isFile() || info.size > 16_384) throw runnerFailure('sandbox-result-invalid');
    const chunks = [];
    for await (const chunk of createReadStream(file, { end: 16_384 })) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks));
  } catch (error) {
    if (['ENOENT', 'EBUSY', 'EPERM'].includes(error.code) || error instanceof SyntaxError) return undefined;
    throw error;
  }
}

module.exports = { createSandboxPackager, buildSandboxConfiguration };
